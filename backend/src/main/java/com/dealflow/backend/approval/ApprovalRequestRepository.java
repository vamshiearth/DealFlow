package com.dealflow.backend.approval;

import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ApprovalRequestRepository extends JpaRepository<ApprovalRequest, Long> {

    List<ApprovalRequest> findByDealIdOrderBySequenceAsc(Long dealId);

    List<ApprovalRequest> findByDealIdOrderByApprovalCycleDescSequenceAsc(Long dealId);

    boolean existsByDealId(Long dealId);

    /**
     * The step each open deal is waiting on: pending, in the deal's latest
     * approval cycle, with no earlier step still pending. One query, whatever
     * the size of the queue.
     */
    @EntityGraph(attributePaths = "deal")
    @Query("""
            select a
            from ApprovalRequest a
            where a.status = com.dealflow.backend.approval.ApprovalStatus.PENDING
              and a.approverRole in :roles
              and a.deal.status not in (
                    com.dealflow.backend.deal.DealStatus.APPROVED,
                    com.dealflow.backend.deal.DealStatus.REJECTED,
                    com.dealflow.backend.deal.DealStatus.CHANGES_REQUESTED)
              and a.approvalCycle = (
                    select max(latest.approvalCycle)
                    from ApprovalRequest latest
                    where latest.deal = a.deal)
              and not exists (
                    select earlier.id
                    from ApprovalRequest earlier
                    where earlier.deal = a.deal
                      and earlier.approvalCycle = a.approvalCycle
                      and earlier.status = com.dealflow.backend.approval.ApprovalStatus.PENDING
                      and earlier.sequence < a.sequence)
            order by a.requestedAt asc, a.id asc
            """)
    List<ApprovalRequest> findActionable(@Param("roles") Collection<ApprovalRole> roles);
}