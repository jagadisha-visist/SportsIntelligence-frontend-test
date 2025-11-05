import React, { useEffect, useRef, useState } from "react";
import "./SubscriptionPricing.scss";

const billingModes = [
  { id: "annual", label: "Yearly", caption: "Best value" },
  { id: "monthly", label: "Monthly", caption: "Pay as you grow" }
];


const proMetrics = [
  { id: "expenses", target: 5000, suffix: "+ Expenses" },
  { id: "bills", target: 1200, suffix: " Automations" }
];

const plans = [
  {
    id: "basic",
    title: "Basic",
    label: "Entry Essentials",
    featured: false,
    primaryTag: "Basic",
    pricing: {
      monthly: { amount: "39.99", cadence: "per month" },
      annual: { amount: "399.99", cadence: "per year" }
    },
    cta: "Buy Now",
    highlight: "Perfect for getting started",
    features: [
      { text: "Income Tracking" },
      { text: "Expense Categorization" }
    ]
  },
  {
    id: "pro",
    title: "Pro",
    label: "Smart AI Assistant",
    featured: true,
    primaryTag: "Pro",
    pricing: {
      monthly: { amount: "69.99", cadence: "per month" },
      annual: {
        amount: "169.99",
        cadence: "per year",
        strike: "69.99",
        equivalent: "36.99",
        badge: "Save 45%"
      }
    },
    cta: "Buy Now",
    highlight: "Advanced intelligence for power users",
    features: [
      { text: "Smart Tracking", metricId: "expenses" },
      { text: "Warranty Tracking" },
      { text: "Subscription Tracking" },
      { text: "Event Categorization", metricId: "bills" }
    ]
  },
  {
    id: "starter",
    title: "Starter",
    label: "Fast Launch",
    featured: false,
    primaryTag: "Starter",
    pricing: {
      monthly: { amount: "36.99", cadence: "per month" },
      annual: { amount: "329.99", cadence: "per year" }
    },
    cta: "Buy Now",
    highlight: "Streamlined essentials for momentum",
    features: [
      { text: "Income Tracking" },
      { text: "Warranty Tracking" },
      { text: "Event Categorization" }
    ]
  }
];

const metricFormatter = new Intl.NumberFormat("en-US");
const amountFormatter = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function SubscriptionPricing() {
  const [billingMode, setBillingMode] = useState("annual");
  const [metricValues, setMetricValues] = useState(proMetrics.map(() => 0));
  const [amountValues, setAmountValues] = useState(() => plans.map((plan) => parseFloat(plan.pricing.annual.amount)));
  const amountValuesRef = useRef(plans.map((plan) => parseFloat(plan.pricing.annual.amount)));
  const amountRafRefs = useRef([]);
  const proRef = useRef(null);
  const proAnimated = useRef(false);
  const rafRefs = useRef([]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    amountValuesRef.current = amountValues;
  }, [amountValues]);

  useEffect(() => {
    const proNode = proRef.current;
    if (!proNode) return;

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting && !proAnimated.current) {
          proAnimated.current = true;
          runMetricAnimation();
        }
      });
    }, { threshold: 0.45 });

    observer.observe(proNode);
    return () => {
      observer.disconnect();
      rafRefs.current.forEach((id) => cancelAnimationFrame(id));
      amountRafRefs.current.forEach((id) => cancelAnimationFrame(id));
    };
  }, []);

  useEffect(() => {
    amountRafRefs.current.forEach((id) => cancelAnimationFrame(id));
    amountRafRefs.current = [];
    plans.forEach((plan, index) => {
      const pricing = plan.pricing[billingMode];
      if (!pricing?.amount) return;
      const target = parseFloat(pricing.amount);
      const start = amountValuesRef.current[index] ?? target;
      animateValue(start, target, 900, (value) => {
        amountValuesRef.current[index] = value;
        setAmountValues((prev) => {
          const next = [...prev];
          next[index] = value;
          return next;
        });
      }, amountRafRefs.current, index);
    });
    return () => {
      amountRafRefs.current.forEach((id) => cancelAnimationFrame(id));
    };
  }, [billingMode]);

  const runMetricAnimation = () => {
    proMetrics.forEach((metric, index) => {
      animateValue(0, metric.target, 1300, (value) => {
        setMetricValues((prev) => {
          const next = [...prev];
          next[index] = value;
          return next;
        });
      }, rafRefs.current, index);
    });
  };

  const handleProHover = () => {
    proAnimated.current = false;
    runMetricAnimation();
  };

  const renderMetric = (metricId) => {
    const index = proMetrics.findIndex((metric) => metric.id === metricId);
    if (index === -1) return null;
    const metric = proMetrics[index];
    const value = metricValues[index] || 0;
    return `${metricFormatter.format(Math.round(value))}${metric.suffix}`;
  };

  return (
    <div className="subscription-pricing">
      <div className="subscription-pricing__overlay" />
      <div className="subscription-pricing__particles" />
      <div className="subscription-pricing__shell">
        <header className="subscription-pricing__header">
          <h1>Choose the Plan That Fits You</h1>
          <p>Find the perfect plan for your needs, whether you're just getting started or ready for advanced tools.</p>
        </header>

        <section className="subscription-pricing__toggle">
          <div className="billing-toggle">
            <span className={`billing-toggle__pill billing-toggle__pill--${billingMode}`} />
            {billingModes.map((mode) => (
              <button
                key={mode.id}
                type="button"
                className={`billing-toggle__option ${billingMode === mode.id ? "is-active" : ""}`}
                onClick={() => setBillingMode(mode.id)}
              >
                <span className="billing-toggle__label">{mode.label}</span>
                <span className="billing-toggle__caption">{mode.caption}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="subscription-pricing__plans">
          {plans.map((plan, index) => {
            const pricing = plan.pricing[billingMode];
            const strike = billingMode === "annual" ? pricing?.strike : undefined;
            const badge = billingMode === "annual" ? pricing?.badge : undefined;
            const equivalent = billingMode === "annual" ? pricing?.equivalent : undefined;
            const cadence = pricing.cadence;
            const isPro = plan.id === "pro";
            const amountValue = amountValues[index] ?? parseFloat(pricing.amount);
            const displayedAmount = amountFormatter.format(amountValue);
            return (
              <article
                key={plan.id}
                className={`plan-card ${plan.featured ? "plan-card--featured" : ""}`}
                ref={isPro ? proRef : undefined}
                onMouseEnter={isPro ? handleProHover : undefined}
                onFocus={isPro ? handleProHover : undefined}
              >
                <div className="plan-card__glass" />
                {plan.featured && <div className="plan-card__halo" />}
                <div className="plan-card__header">
                  <span className="plan-card__tag">{plan.primaryTag}</span>
                  <h2>{plan.title}</h2>
                  <p>{plan.highlight}</p>
                </div>
                <div className="plan-card__price">
                  <div className="plan-card__main">
                    <span className="plan-card__currency">$</span>
                    <span className="plan-card__amount">{displayedAmount}</span>
                  </div>
                  <div className="plan-card__cadence">
                    <span>{cadence}</span>
                    {equivalent && <em>{`≈ $${equivalent}/mo`}</em>}
                  </div>
                  {strike && (
                    <div className="plan-card__strike">
                      <span className="plan-card__strike-price">${strike}</span>
                      {badge && <span className="plan-card__badge">{badge}</span>}
                    </div>
                  )}
                </div>
                <ul className="plan-card__features">
                  {plan.features.map((feature) => (
                    <li key={feature.text} className="plan-card__feature">
                      <span className="plan-card__bullet" />
                      <div className="plan-card__feature-copy">
                        <span>{feature.text}</span>
                        {feature.metricId && (
                          <strong className="plan-card__metric">{renderMetric(feature.metricId)}</strong>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="plan-card__footer">
                  {plan.label && <span className="plan-card__label">{plan.label}</span>}
                  <button type="button" className="plan-card__cta">
                    <span>{plan.cta}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      </div>
    </div>
  );
}

function animateValue(start, end, duration, onUpdate, store, index) {
  const startTime = { current: 0 };

  const step = (timestamp) => {
    if (!startTime.current) startTime.current = timestamp;
    const elapsed = timestamp - startTime.current;
    const progress = Math.min(elapsed / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 4);
    const value = start + (end - start) * eased;
    onUpdate(value);
    if (progress < 1) {
      store[index] = requestAnimationFrame(step);
    }
  };

  store[index] = requestAnimationFrame(step);
}
