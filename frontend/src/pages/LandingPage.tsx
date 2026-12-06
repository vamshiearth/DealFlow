import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { useAuth } from '../auth/AuthContext'
import { getToken } from '../auth/tokenStorage'
import type { DealStatus } from '../types/deal'
import {
  formatCurrency,
  formatDealStatus,
  getDealStatusClass,
} from '../utils/formatters'

const GITHUB_URL = 'https://github.com/vamshiearth/DealFlow'
const DEMO_PASSWORD = 'DealFlow@2026'

/* ------------------------------------------------------------------ */
/* Scroll helpers                                                      */
/* ------------------------------------------------------------------ */

function useInView<T extends HTMLElement>(threshold = 0.2) {
  const ref = useRef<T | null>(null)
  const [inView, setInView] = useState(false)

  useEffect(() => {
    const element = ref.current
    if (!element) {
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setInView(true)
            observer.disconnect()
          }
        })
      },
      { threshold },
    )

    observer.observe(element)
    return () => observer.disconnect()
  }, [threshold])

  return { ref, inView }
}

function Reveal({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) {
  const { ref, inView } = useInView<HTMLDivElement>(0.12)

  return (
    <div
      ref={ref}
      className={`landing-reveal ${inView ? 'landing-reveal-visible' : ''} ${className}`}
    >
      {children}
    </div>
  )
}

function Counter({
  value,
  suffix = '',
}: {
  value: number
  suffix?: string
}) {
  const { ref, inView } = useInView<HTMLSpanElement>(0.4)
  const [display, setDisplay] = useState(0)

  useEffect(() => {
    if (!inView) {
      return
    }

    const duration = 1100
    const start = performance.now()
    let frame = 0

    const tick = (now: number) => {
      const progress = Math.min((now - start) / duration, 1)
      const eased = 1 - Math.pow(1 - progress, 3)
      setDisplay(Math.round(eased * value))
      if (progress < 1) {
        frame = requestAnimationFrame(tick)
      }
    }

    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [inView, value])

  return (
    <span ref={ref}>
      {display}
      {suffix}
    </span>
  )
}

/* ------------------------------------------------------------------ */
/* Lifecycle pipeline                                                  */
/* ------------------------------------------------------------------ */

const PIPELINE_STEPS: DealStatus[] = [
  'DRAFT',
  'SUBMITTED',
  'MANAGER_REVIEW',
  'FINANCE_REVIEW',
  'VP_REVIEW',
  'APPROVED',
]

function LifecyclePipeline() {
  const { ref, inView } = useInView<HTMLDivElement>(0.3)
  const [active, setActive] = useState(-1)

  useEffect(() => {
    if (!inView) {
      return
    }

    let step = 0
    setActive(0)

    const id = window.setInterval(() => {
      step += 1
      if (step >= PIPELINE_STEPS.length) {
        window.clearInterval(id)
        return
      }
      setActive(step)
    }, 650)

    return () => window.clearInterval(id)
  }, [inView])

  return (
    <div ref={ref}>
      <div className="landing-pipeline">
        {PIPELINE_STEPS.map((status, index) => (
          <div key={status} className="landing-pipe-item">
            <div
              className={`landing-pipe-step ${
                index <= active ? 'landing-pipe-step-active' : ''
              } ${status === 'APPROVED' && index <= active ? 'landing-pipe-step-done' : ''}`}
            >
              {formatDealStatus(status)}
            </div>
            {index < PIPELINE_STEPS.length - 1 && (
              <span className="landing-pipe-arrow" aria-hidden="true">
                →
              </span>
            )}
          </div>
        ))}
      </div>
      <p className="landing-pipe-exits">
        Side exits at any stage:{' '}
        <span className="status-badge status-rejected">Rejected</span>{' '}
        <span className="status-badge status-changes-requested">
          Changes Requested
        </span>{' '}
        <span className="status-badge status-cancelled">Cancelled</span>
      </p>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Routing calculator                                                  */
/* ------------------------------------------------------------------ */

const ROLE_ORDER = ['Sales Manager', 'Finance', 'VP Sales']

function computeChain(discount: number, margin: number, value: number) {
  const roles = new Set<string>()

  if (discount >= 10) {
    roles.add('Sales Manager')
  }
  if (discount > 20) {
    roles.add('Finance')
  }
  if (discount > 30) {
    roles.add('VP Sales')
  }
  if (margin < 15) {
    roles.add('Finance')
  }
  if (value > 500000) {
    roles.add('VP Sales')
  }

  return ROLE_ORDER.filter((role) => roles.has(role))
}

function chainReasons(discount: number, margin: number, value: number) {
  const reasons: string[] = []

  if (discount >= 10 && discount <= 20) {
    reasons.push(`Discount ${discount}% is in the 10–20% band → Sales Manager.`)
  }
  if (discount > 20 && discount <= 30) {
    reasons.push(
      `Discount ${discount}% is in the 20–30% band → Sales Manager + Finance.`,
    )
  }
  if (discount > 30) {
    reasons.push(
      `Discount ${discount}% is above 30% → Sales Manager + Finance + VP Sales.`,
    )
  }
  if (discount < 10) {
    reasons.push(`Discount ${discount}% is below 10% → no approval needed.`)
  }
  if (margin < 15) {
    reasons.push(`Margin ${margin}% is below 15% → Finance reviews.`)
  }
  if (value > 500000) {
    reasons.push(
      `Deal value ${formatCurrency(value)} is above $500,000 → VP Sales reviews.`,
    )
  }

  return reasons
}

function RoutingCalculator() {
  const [discount, setDiscount] = useState(27)
  const [margin, setMargin] = useState(13)
  const [value, setValue] = useState(520000)

  const chain = computeChain(discount, margin, value)
  const reasons = chainReasons(discount, margin, value)
  const exceptionRequired = discount > 20

  return (
    <div className="landing-calc">
      <div className="landing-calc-controls">
        <div className="landing-slider-row">
          <label htmlFor="landing-discount">
            Discount <strong>{discount}%</strong>
          </label>
          <input
            id="landing-discount"
            type="range"
            min={0}
            max={40}
            step={1}
            value={discount}
            onChange={(event) => setDiscount(Number(event.target.value))}
          />
        </div>
        <div className="landing-slider-row">
          <label htmlFor="landing-margin">
            Margin <strong>{margin}%</strong>
          </label>
          <input
            id="landing-margin"
            type="range"
            min={0}
            max={40}
            step={1}
            value={margin}
            onChange={(event) => setMargin(Number(event.target.value))}
          />
        </div>
        <div className="landing-slider-row">
          <label htmlFor="landing-value">
            Deal value <strong>{formatCurrency(value)}</strong>
          </label>
          <input
            id="landing-value"
            type="range"
            min={50000}
            max={1000000}
            step={10000}
            value={value}
            onChange={(event) => setValue(Number(event.target.value))}
          />
        </div>
      </div>

      <div className="landing-calc-result">
        <h4>Required approval chain</h4>
        {chain.length === 0 ? (
          <p className="landing-chain-empty">
            No approval required — this deal can proceed without a review
            chain.
          </p>
        ) : (
          <div className="landing-chain">
            {chain.map((role, index) => (
              <span key={role} className="landing-chain-item">
                <span className="landing-chain-chip">{role}</span>
                {index < chain.length - 1 && (
                  <span className="landing-pipe-arrow" aria-hidden="true">
                    →
                  </span>
                )}
              </span>
            ))}
          </div>
        )}
        <ul className="landing-calc-reasons">
          {reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
        {exceptionRequired && (
          <p className="landing-exception-note">
            Exception required before submission — discount {discount}% is
            above the standard policy limit of 20%.
          </p>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Demo data charts                                                    */
/* ------------------------------------------------------------------ */

type DemoDeal = {
  quoteNumber: string
  customerName: string
  dealValue: number
  discountPercentage: number
  marginPercentage: number
  status: DealStatus
  note?: string
}

const DEMO_DEALS: DemoDeal[] = [
  {
    quoteNumber: 'Q-10005',
    customerName: 'GreenBridge Logistics',
    dealValue: 520000,
    discountPercentage: 27,
    marginPercentage: 13,
    status: 'APPROVED',
  },
  {
    quoteNumber: 'Q-10012',
    customerName: 'NorthPeak Retail Group',
    dealValue: 310000,
    discountPercentage: 24,
    marginPercentage: 18,
    status: 'FINANCE_REVIEW',
  },
  {
    quoteNumber: 'Q-10018',
    customerName: 'BlueHarbor Foods',
    dealValue: 85000,
    discountPercentage: 8,
    marginPercentage: 22,
    status: 'DRAFT',
  },
  {
    quoteNumber: 'Q-10021',
    customerName: 'Summit Health Systems',
    dealValue: 640000,
    discountPercentage: 32,
    marginPercentage: 11,
    status: 'DRAFT',
    note: 'Exception pending',
  },
]

const MAX_DEAL_VALUE = Math.max(...DEMO_DEALS.map((deal) => deal.dealValue))
const DISCOUNT_SCALE = 40

function BarRow({
  label,
  displayValue,
  widthPercent,
  overLimit = false,
}: {
  label: string
  displayValue: string
  widthPercent: number
  overLimit?: boolean
}) {
  const { ref, inView } = useInView<HTMLDivElement>(0.3)

  return (
    <div ref={ref} className="landing-bar-row">
      <span className="landing-bar-label">{label}</span>
      <div className="landing-bar-track">
        <div
          className={`landing-bar-fill ${overLimit ? 'landing-bar-fill-over' : ''}`}
          style={{ width: inView ? `${widthPercent}%` : '0%' }}
        />
      </div>
      <span className="landing-bar-value">{displayValue}</span>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Demo logins                                                         */
/* ------------------------------------------------------------------ */

const DEMO_LOGINS = [
  { email: 'maya@dealflow.demo', role: 'Sales Rep' },
  { email: 'daniel@dealflow.demo', role: 'Sales Manager' },
  { email: 'sophia@dealflow.demo', role: 'Finance' },
  { email: 'marcus@dealflow.demo', role: 'VP Sales' },
  { email: 'ethan@dealflow.demo', role: 'CPQ Admin' },
]

function CopyEmailButton({ email }: { email: string }) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(email)
    } catch {
      const textarea = document.createElement('textarea')
      textarea.value = email
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      document.body.removeChild(textarea)
    }

    setCopied(true)
    window.setTimeout(() => setCopied(false), 1600)
  }

  return (
    <button type="button" className="landing-copy-btn" onClick={copy}>
      {copied ? 'Copied' : 'Copy email'}
    </button>
  )
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

const PROCESS_STEPS = [
  {
    title: 'Deal created from CPQ quote data',
    body: 'A deal starts from a CPQ quote — quote number, customer, deal value, discount percentage, and margin percentage are captured as a draft the deal desk can govern.',
  },
  {
    title: 'Policy check',
    body: 'The standard discount policy allows up to 20%. Above that limit, submission is blocked until a discount exception is requested and approved — pending, rejected, or superseded exceptions do not count.',
  },
  {
    title: 'Dynamic routing',
    body: 'When a valid deal is submitted, the approval chain is calculated from the deal\u2019s own numbers: discount band, margin, and deal value decide which reviewers are required, in sequence.',
  },
  {
    title: 'Sequential approvals',
    body: 'Only the active approval step can be acted on — later approvers cannot skip earlier stages. Approvers can approve, reject, or request changes, with approval cycles and stale / superseded approval protection.',
  },
  {
    title: 'Audit trail',
    body: 'Every lifecycle event is recorded — event type, actor, entity, and timestamp — from deal creation and exception decisions through submission, each approval, and the final decision.',
  },
]

const WALKTHROUGH_STEPS = [
  {
    title: 'Exception requested',
    body: 'The 27% discount is above the 20% policy limit, so Maya (Sales Rep) requests a discount exception before the deal can be submitted.',
  },
  {
    title: 'Manager approves the exception',
    body: 'Daniel (Sales Manager) approves the exception, which satisfies the policy requirement for this deal.',
  },
  {
    title: 'Deal submitted',
    body: 'Routing runs on the deal\u2019s numbers: 27% discount, 13% margin, $520,000 value. The chain is Sales Manager → Finance → VP Sales.',
  },
  {
    title: 'Sales Manager approves',
    body: 'The 20–30% discount band puts the Sales Manager first in the chain.',
  },
  {
    title: 'Finance approves',
    body: 'Finance reviews because of the discount band — and because the 13% margin is below the 15% threshold.',
  },
  {
    title: 'VP Sales approves',
    body: 'The $520,000 value is above the $500,000 threshold, so VP Sales is the final step.',
  },
  {
    title: 'Approved',
    body: 'Every required step approved in sequence. The deal is APPROVED, with the full history in the audit trail.',
  },
]

const ROLES = [
  {
    name: 'Sales Rep',
    duty: 'Creates deals from CPQ quotes, requests discount exceptions, and submits deals for approval.',
  },
  {
    name: 'Sales Manager',
    duty: 'First approval step for discounted deals and the approver of discount exceptions.',
  },
  {
    name: 'Finance',
    duty: 'Reviews higher discount bands and any deal whose margin falls below 15%.',
  },
  {
    name: 'VP Sales',
    duty: 'Final approval for deals above 30% discount or $500,000 in value.',
  },
  {
    name: 'CPQ Admin',
    duty: 'Administers the CPQ side of the platform and its quote data.',
  },
]

const STACK_ITEMS = [
  'Java 21',
  'Spring Boot',
  'Spring Security',
  'JWT',
  'BCrypt',
  'React',
  'TypeScript',
  'Vite',
  'PostgreSQL 16',
  'Docker',
  'Nginx',
]

function LandingPage() {
  const { isAuthenticated } = useAuth()
  const signedIn = isAuthenticated || getToken() !== null

  return (
    <div className="landing-page">
      <header className="landing-header">
        <div className="landing-header-inner">
          <span className="landing-logo">DealFlow</span>
          <nav className="landing-nav">
            <a href="#process">The Process</a>
            <a href="#routing">Routing Rules</a>
            <a href="#demo">Live Demo</a>
          </nav>
          <div className="landing-header-actions">
            {!signedIn && (
              <Link className="landing-signin-link" to="/login">
                Sign in
              </Link>
            )}
            {signedIn ? (
              <Link className="landing-btn-primary" to="/dashboard">
                Open dashboard
              </Link>
            ) : (
              <Link className="landing-btn-primary" to="/login">
                Launch the app
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="landing-main">
        {/* Hero */}
        <section className="landing-hero">
          <Reveal>
            <p className="landing-hero-eyebrow">DealFlow</p>
            <h1 className="landing-hero-title">
              Enterprise CPQ Deal Desk &amp; Approval Automation
            </h1>
            <p className="landing-hero-line">
              CPQ builds and prices the quote. DealFlow determines how the
              organization safely approves it.
            </p>
            <div className="landing-hero-actions">
              {signedIn ? (
                <Link
                  className="landing-btn-light"
                  to="/dashboard"
                >
                  Open dashboard
                </Link>
              ) : (
                <Link className="landing-btn-light" to="/login">
                  Launch the app
                </Link>
              )}
              <a
                className="landing-btn-outline-light"
                href={GITHUB_URL}
                target="_blank"
                rel="noreferrer"
              >
                View on GitHub
              </a>
            </div>
            <div className="landing-stats">
              <div className="landing-stat">
                <span className="landing-stat-value">
                  <Counter value={20} suffix="%" />
                </span>
                <span className="landing-stat-label">
                  Standard discount policy limit
                </span>
              </div>
              <div className="landing-stat">
                <span className="landing-stat-value">
                  <Counter value={5} />
                </span>
                <span className="landing-stat-label">
                  Role-based access roles
                </span>
              </div>
              <div className="landing-stat">
                <span className="landing-stat-value">
                  <Counter value={57} />
                </span>
                <span className="landing-stat-label">Automated tests</span>
              </div>
              <div className="landing-stat">
                <span className="landing-stat-value">
                  <Counter value={7} />
                </span>
                <span className="landing-stat-label">CI workflows</span>
              </div>
            </div>
          </Reveal>
        </section>

        {/* The problem */}
        <section className="landing-section">
          <Reveal>
            <h2 className="landing-h2">A quote is not an approval</h2>
            <p className="landing-body">
              Enterprise sales teams need more than a generated quote.
              High-value or highly discounted deals may require management,
              finance, or executive review before anyone can safely say yes.
            </p>
            <p className="landing-body">
              DealFlow is the workflow layer between CPQ-generated quote data
              and the final business decision. It combines quote data,
              configurable policy checks, discount exceptions, sequential
              approvals, role-based access control, and an auditable deal
              history — so every approval follows policy and leaves a paper
              trail.
            </p>
          </Reveal>
        </section>

        {/* The process */}
        <section className="landing-section" id="process">
          <Reveal>
            <h2 className="landing-h2">How a deal moves through DealFlow</h2>
          </Reveal>
          <div className="landing-steps">
            {PROCESS_STEPS.map((step, index) => (
              <Reveal key={step.title} className="landing-step-card">
                <span className="landing-step-number">{index + 1}</span>
                <h3 className="landing-h3">{step.title}</h3>
                <p className="landing-body">{step.body}</p>
              </Reveal>
            ))}
          </div>

          <Reveal className="landing-card">
            <h3 className="landing-h3">The deal lifecycle</h3>
            <LifecyclePipeline />
          </Reveal>
        </section>

        {/* Routing rules + calculator */}
        <section className="landing-section" id="routing">
          <Reveal>
            <h2 className="landing-h2">Dynamic approval routing</h2>
            <p className="landing-body">
              Approval requirements are calculated from the deal itself.
              Duplicate roles are removed while preserving the required
              sequence.
            </p>
          </Reveal>
          <Reveal className="landing-card">
            <table className="landing-rules-table">
              <thead>
                <tr>
                  <th>Condition</th>
                  <th>Required approval</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Discount below 10%</td>
                  <td>None</td>
                </tr>
                <tr>
                  <td>Discount 10%–20%</td>
                  <td>Sales Manager</td>
                </tr>
                <tr>
                  <td>Discount above 20%–30%</td>
                  <td>Sales Manager + Finance</td>
                </tr>
                <tr>
                  <td>Discount above 30%</td>
                  <td>Sales Manager + Finance + VP Sales</td>
                </tr>
                <tr>
                  <td>Margin below 15%</td>
                  <td>Finance</td>
                </tr>
                <tr>
                  <td>Deal value above $500,000</td>
                  <td>VP Sales</td>
                </tr>
              </tbody>
            </table>
          </Reveal>

          <Reveal>
            <h3 className="landing-h3">Try it — build a deal</h3>
            <p className="landing-body">
              Move the sliders and watch the required approval chain change.
              The defaults are the GreenBridge Logistics deal from the
              walk-through below.
            </p>
          </Reveal>
          <Reveal>
            <RoutingCalculator />
          </Reveal>
        </section>

        {/* Worked example */}
        <section className="landing-section">
          <Reveal>
            <h2 className="landing-h2">
              Walk-through: Q-10005, GreenBridge Logistics
            </h2>
            <p className="landing-body">
              $520,000 deal value · 27% discount · 13% margin. Three
              different rules fire on this one deal, so it travels the full
              chain.
            </p>
          </Reveal>
          <div className="landing-timeline">
            {WALKTHROUGH_STEPS.map((step, index) => (
              <Reveal key={step.title} className="landing-timeline-step">
                <span className="landing-timeline-dot">{index + 1}</span>
                <div>
                  <h3 className="landing-h3">{step.title}</h3>
                  <p className="landing-body">{step.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        {/* Live demo data */}
        <section className="landing-section" id="demo">
          <Reveal>
            <h2 className="landing-h2">The live demo, in numbers</h2>
            <p className="landing-body">
              These are the four deals seeded in the running demo — the same
              ones you will see on the dashboard after signing in.
            </p>
          </Reveal>

          <Reveal className="landing-card">
            <h3 className="landing-h3">Deal value</h3>
            <div className="landing-chart">
              {DEMO_DEALS.map((deal) => (
                <BarRow
                  key={deal.quoteNumber}
                  label={`${deal.quoteNumber} · ${deal.customerName}`}
                  displayValue={formatCurrency(deal.dealValue)}
                  widthPercent={(deal.dealValue / MAX_DEAL_VALUE) * 100}
                />
              ))}
            </div>
          </Reveal>

          <Reveal className="landing-card">
            <h3 className="landing-h3">Discount vs. the 20% policy limit</h3>
            <div className="landing-chart landing-chart-discount">
              <div
                className="landing-policy-marker"
                style={{ left: `calc(192px + (100% - 284px) * ${20 / DISCOUNT_SCALE})` }}
              >
                <span>Policy limit 20%</span>
              </div>
              {DEMO_DEALS.map((deal) => (
                <BarRow
                  key={deal.quoteNumber}
                  label={`${deal.quoteNumber} · ${deal.customerName}`}
                  displayValue={`${deal.discountPercentage}%`}
                  widthPercent={
                    (deal.discountPercentage / DISCOUNT_SCALE) * 100
                  }
                  overLimit={deal.discountPercentage > 20}
                />
              ))}
            </div>
            <p className="landing-body">
              Anything past the line needed an approved exception before it
              could be submitted.
            </p>
          </Reveal>

          <div className="landing-deal-grid">
            {DEMO_DEALS.map((deal) => (
              <Reveal key={deal.quoteNumber} className="landing-deal-card">
                <div className="landing-deal-head">
                  <strong>{deal.quoteNumber}</strong>
                  <span
                    className={`status-badge status-${getDealStatusClass(deal.status)}`}
                  >
                    {formatDealStatus(deal.status)}
                  </span>
                </div>
                <p className="landing-deal-customer">{deal.customerName}</p>
                <p className="landing-deal-meta">
                  {formatCurrency(deal.dealValue)} · {deal.discountPercentage}
                  % discount · {deal.marginPercentage}% margin
                </p>
                {deal.note && (
                  <span className="status-badge status-pending">
                    {deal.note}
                  </span>
                )}
              </Reveal>
            ))}
          </div>
        </section>

        {/* Roles */}
        <section className="landing-section">
          <Reveal>
            <h2 className="landing-h2">Five roles, enforced server-side</h2>
          </Reveal>
          <div className="landing-roles">
            {ROLES.map((role) => (
              <Reveal key={role.name} className="landing-role-card">
                <h3 className="landing-h3">{role.name}</h3>
                <p className="landing-body">{role.duty}</p>
              </Reveal>
            ))}
          </div>
        </section>

        {/* Architecture */}
        <section className="landing-section">
          <Reveal>
            <h2 className="landing-h2">Architecture</h2>
            <p className="landing-body">
              One public origin: Nginx serves the React application and
              proxies <code>/api/*</code> to the Spring Boot API.
            </p>
          </Reveal>
          <Reveal className="landing-card">
            <div className="landing-arch">
              <div className="landing-arch-box">
                <strong>Browser</strong>
                <span>React + TypeScript</span>
              </div>
              <span className="landing-pipe-arrow" aria-hidden="true">
                →
              </span>
              <div className="landing-arch-box">
                <strong>Nginx</strong>
                <span>
                  Serves React at / · proxies /api/*
                </span>
              </div>
              <span className="landing-pipe-arrow" aria-hidden="true">
                →
              </span>
              <div className="landing-arch-box landing-arch-box-dark">
                <strong>Spring Boot REST API</strong>
                <span>Auth · Deals · Approvals · Exceptions · CPQ · Audit</span>
              </div>
              <span className="landing-pipe-arrow" aria-hidden="true">
                →
              </span>
              <div className="landing-arch-box">
                <strong>PostgreSQL 16</strong>
                <span>Deals, approvals, exceptions, audit events</span>
              </div>
            </div>
            <p className="landing-body landing-arch-note">
              CPQ access sits behind an adapter boundary (CpqService →
              CpqClient). The current project uses a reproducible mock CPQ
              implementation — it is not connected to a production Oracle CPQ
              instance. A real Oracle CPQ REST adapter can replace the mock
              without changing the DealFlow business workflow.
            </p>
          </Reveal>

          <Reveal className="landing-card">
            <h3 className="landing-h3">Stack &amp; quality</h3>
            <div className="landing-stack">
              {STACK_ITEMS.map((item) => (
                <span key={item} className="landing-stack-pill">
                  {item}
                </span>
              ))}
            </div>
            <p className="landing-body">
              Seven GitHub Actions workflows gate every change: backend CI
              (Maven tests and package), frontend CI (production build),
              Docker build validation, OWASP Dependency-Check with npm
              audit, Gitleaks secret scanning, Trivy container scanning, and
              a Docker Compose smoke test. Security controls include JWT
              authentication, Spring Security, server-side authorization,
              BCrypt password hashing, approval sequencing, stale approval
              protection, exception enforcement, and audit logging.
            </p>
          </Reveal>
        </section>

        {/* Demo access */}
        <section className="landing-section">
          <Reveal className="landing-demo-card">
            <h2 className="landing-h2">Try the live demo</h2>
            <p className="landing-body">
              Sign in with any of the demo accounts — every account uses the
              password <strong>{DEMO_PASSWORD}</strong>. Each role sees the
              app from its own seat in the approval chain.
            </p>
            <div className="landing-demo-logins">
              {DEMO_LOGINS.map((login) => (
                <div key={login.email} className="landing-demo-login">
                  <div className="landing-demo-login-info">
                    <span className="landing-demo-email">{login.email}</span>
                    <span className="landing-demo-role">{login.role}</span>
                  </div>
                  <CopyEmailButton email={login.email} />
                </div>
              ))}
            </div>
            {signedIn ? (
              <Link className="landing-btn-primary" to="/dashboard">
                Open dashboard
              </Link>
            ) : (
              <Link className="landing-btn-primary" to="/login">
                Launch the app
              </Link>
            )}
          </Reveal>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-footer-inner">
          <span>DealFlow — built by Vamshi Kasarla</span>
          <a href={GITHUB_URL} target="_blank" rel="noreferrer">
            github.com/vamshiearth/DealFlow
          </a>
        </div>
      </footer>
    </div>
  )
}

export default LandingPage
