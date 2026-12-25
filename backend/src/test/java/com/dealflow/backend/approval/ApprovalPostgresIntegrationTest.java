package com.dealflow.backend.approval;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.math.BigDecimal;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;

import javax.sql.DataSource;

import jakarta.persistence.EntityManagerFactory;

import org.flywaydb.core.Flyway;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.support.TransactionTemplate;

import com.dealflow.backend.deal.Deal;
import com.dealflow.backend.deal.DealRepository;
import com.dealflow.backend.deal.DealService;
import com.dealflow.backend.deal.DealStatus;

/**
 * Behaviour that only a real PostgreSQL can prove: migrations, row versions and query counts.
 * Runs when DEALFLOW_TEST_DATABASE_URL is set, as it is in Backend CI. The database is emptied.
 */
@SpringBootTest(properties = {
        "spring.datasource.url=${DEALFLOW_TEST_DATABASE_URL}",
        "spring.datasource.username=${DEALFLOW_TEST_DATABASE_USERNAME}",
        "spring.datasource.password=${DEALFLOW_TEST_DATABASE_PASSWORD}",
        "spring.jpa.hibernate.ddl-auto=validate",
        "spring.jpa.properties.hibernate.generate_statistics=true",
        "jwt.secret=test-secret-key-for-local-dev-and-tests-should-be-long-enough"
})
@EnabledIfEnvironmentVariable(named = "DEALFLOW_TEST_DATABASE_URL", matches = ".+")
class ApprovalPostgresIntegrationTest {

    private static final String REP = "rep@example.test";
    private static final String MANAGER_A = "manager-a@example.test";
    private static final String MANAGER_B = "manager-b@example.test";
    private static final String ADMIN = "admin@example.test";

    @Autowired
    private ApprovalRequestService approvalService;

    @Autowired
    private DealService dealService;

    @Autowired
    private ApprovalRequestRepository approvals;

    @Autowired
    private DealRepository deals;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private TransactionTemplate transactions;

    @Autowired
    private EntityManagerFactory entityManagerFactory;

    @Autowired
    private DataSource dataSource;

    private final AtomicInteger quoteNumbers = new AtomicInteger();

    @BeforeEach
    void setUp() {
        jdbc.execute("TRUNCATE audit_events, exceptions, approval_requests, deals, user_roles, users "
                + "RESTART IDENTITY CASCADE");
        for (String email : List.of(REP, MANAGER_A, MANAGER_B, ADMIN)) {
            jdbc.update("""
                    INSERT INTO users (email, first_name, last_name, password_hash, created_at, updated_at)
                    VALUES (?, 'Test', 'User', 'not-a-real-hash', now(), now())
                    """, email);
        }
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void secondDecisionOnAStaleApprovalIsRefused() {
        Long approvalId = submittedDealWaitingForManager(REP, "SALES_REP");

        assertThrows(OptimisticLockingFailureException.class, () ->
                transactions.executeWithoutResult(status -> {
                    // Manager A has the approval and the deal loaded...
                    Long dealId = approvals.findById(approvalId).orElseThrow().getDeal().getId();
                    deals.findById(dealId).orElseThrow().getStatus();

                    // ...manager B approves and commits first...
                    inAnotherThread(() -> approveAs(MANAGER_B, "SALES_MANAGER", approvalId));

                    // ...so manager A is now deciding on out-of-date data.
                    approveAs(MANAGER_A, "SALES_MANAGER", approvalId);
                }));

        assertEquals(1, approvedEvents());
        assertEquals(userId(MANAGER_B), jdbc.queryForObject(
                "SELECT resolved_by FROM approval_requests WHERE id = ?", Long.class, approvalId));
    }

    @Test
    void onlyOneOfTwoSimultaneousApprovalsSucceeds() throws Exception {
        int rounds = 20;
        ExecutorService pool = Executors.newFixedThreadPool(2);

        try {
            for (int round = 1; round <= rounds; round++) {
                Long approvalId = submittedDealWaitingForManager(REP, "SALES_REP");
                CyclicBarrier start = new CyclicBarrier(2);

                Future<Boolean> a = pool.submit(attempt(start, MANAGER_A, approvalId));
                Future<Boolean> b = pool.submit(attempt(start, MANAGER_B, approvalId));

                assertEquals(1, (a.get() ? 1 : 0) + (b.get() ? 1 : 0), "round " + round);
                assertEquals(round, approvedEvents(), "one audit entry per decision");
            }
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void nobodyCanDecideOnADealTheyCreated() {
        Long approvalId = submittedDealWaitingForManager(ADMIN, "CPQ_ADMIN");

        signIn(ADMIN, "CPQ_ADMIN");
        assertThrows(SelfApprovalException.class, () -> approvalService.approve(approvalId, null));
        assertThrows(SelfApprovalException.class, () -> approvalService.reject(approvalId, null));
        assertThrows(SelfApprovalException.class, () -> approvalService.requestChanges(approvalId, null));
        assertEquals(0, approvedEvents());

        approveAs(MANAGER_A, "SALES_MANAGER", approvalId);
        assertEquals(1, approvedEvents());
    }

    @Test
    void approvalQueueTakesOneQueryAndShowsOnlyTheNextStep() {
        int size = 12;
        for (int i = 0; i < size; i++) {
            // More than $500,000 with a 15% discount: sales manager, then VP.
            submittedDeal(REP, "SALES_REP", "600000.00");
        }
        Statistics statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
        statistics.clear();

        List<ApprovalRequest> queue = approvalService.getActivePendingApprovals(null);

        assertEquals(1, statistics.getPrepareStatementCount());
        assertEquals(size, queue.size());
        assertEquals(size, queue.stream()
                .filter(approval -> approval.getApproverRole() == ApprovalRole.SALES_MANAGER)
                .count());
        assertEquals(0, approvalService.getActivePendingApprovals(ApprovalRole.VP_SALES).size());

        approveAs(MANAGER_A, "SALES_MANAGER", queue.get(0).getId());
        assertEquals(size - 1,
                approvalService.getActivePendingApprovals(ApprovalRole.SALES_MANAGER).size());
        assertEquals(1, approvalService.getActivePendingApprovals(ApprovalRole.VP_SALES).size());
    }

    /** The live database was created by hand from scripts 1 to 7, with no Flyway history. */
    @Test
    void databaseSetUpByHandIsUpgradedWithoutLosingData() {
        String schema = "set_up_by_hand";
        jdbc.execute("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
        Flyway.configure().dataSource(dataSource).defaultSchema(schema).target("7").load().migrate();
        jdbc.execute("DROP TABLE " + schema + ".flyway_schema_history");
        jdbc.update("INSERT INTO " + schema + ".users (email, first_name, last_name, password_hash, "
                + "created_at, updated_at) VALUES ('old@example.test', 'Old', 'User', 'x', now(), now())");
        jdbc.update("INSERT INTO " + schema + ".deals (quote_number, customer_name, deal_value, "
                + "discount_percentage, margin_percentage, created_at, updated_at) "
                + "VALUES ('OLD-1', 'Existing customer', 100, 5, 30, now(), now())");
        jdbc.update("INSERT INTO " + schema + ".audit_events (deal_id, entity_type, event_type, actor_type, "
                + "actor_user_id, created_at) VALUES (1, 'DEAL', 'DEAL_CREATED', 'USER', 1, now())");

        Flyway upgrade = Flyway.configure().dataSource(dataSource).defaultSchema(schema)
                .baselineOnMigrate(true).baselineVersion("7").load();

        assertEquals(1, upgrade.migrate().migrationsExecuted);
        assertEquals("8", upgrade.info().current().getVersion().getVersion());
        assertEquals(1L, jdbc.queryForObject(
                "SELECT created_by FROM " + schema + ".deals WHERE quote_number = 'OLD-1' AND version = 0",
                Long.class));
        jdbc.execute("DROP SCHEMA " + schema + " CASCADE");
    }

    private Callable<Boolean> attempt(CyclicBarrier start, String manager, Long approvalId) {
        return () -> {
            start.await();
            try {
                approveAs(manager, "SALES_MANAGER", approvalId);
                return true;
            } catch (OptimisticLockingFailureException | IllegalStateException refused) {
                return false;
            }
        };
    }

    private Long submittedDealWaitingForManager(String email, String role) {
        Long dealId = submittedDeal(email, role, "100000.00");
        return approvals.findByDealIdOrderBySequenceAsc(dealId).get(0).getId();
    }

    private Long submittedDeal(String email, String role, String value) {
        signIn(email, role);
        Deal deal = new Deal();
        deal.setQuoteNumber("Q-TEST-" + quoteNumbers.incrementAndGet());
        deal.setCustomerName("Test customer");
        deal.setDealValue(new BigDecimal(value));
        deal.setDiscountPercentage(new BigDecimal("15.00"));
        deal.setMarginPercentage(new BigDecimal("30.00"));
        Long id = dealService.createDeal(deal).getId();
        assertEquals(DealStatus.MANAGER_REVIEW, dealService.submitDeal(id).getStatus());
        return id;
    }

    private void approveAs(String email, String role, Long approvalId) {
        signIn(email, role);
        approvalService.approve(approvalId, null);
    }

    private void signIn(String email, String role) {
        SecurityContextHolder.getContext().setAuthentication(
                UsernamePasswordAuthenticationToken.authenticated(
                        email, null, List.of(new SimpleGrantedAuthority("ROLE_" + role))));
    }

    private void inAnotherThread(Runnable action) {
        try (ExecutorService thread = Executors.newSingleThreadExecutor()) {
            thread.submit(action).get();
        } catch (Exception exception) {
            throw new AssertionError(exception);
        }
    }

    private int approvedEvents() {
        return jdbc.queryForObject(
                "SELECT count(*) FROM audit_events WHERE event_type = 'APPROVAL_APPROVED'", Integer.class);
    }

    private Long userId(String email) {
        return jdbc.queryForObject("SELECT id FROM users WHERE email = ?", Long.class, email);
    }
}
