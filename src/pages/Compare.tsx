import { Link } from "react-router-dom";
import { ArrowRight, Award, CheckCircle2, Cpu, Globe2, HelpCircle, ShieldCheck, Sparkles, Timer } from "lucide-react";
import SEO from "@/components/SEO";
import { TopNav } from "@/components/qb/TopNav";
import { Signature } from "@/components/qb/Signature";

const SITE_URL = "https://qblink.tech";

const COMPARISON_ROWS = [
  {
    platform: "QBlink",
    badge: "Zero-Hardware · India",
    highlight: true,
    targetMarket: "Indian clinics, OPD hospitals, cafés, restaurants & salons",
    hardwareRequired: "Zero hardware — browser-native QR tokens & live web passes on any phone or desktop",
    aiMultilingual: "5-Factor Gemini AI Queue Health Score, dynamic wait ETAs, and live EN / हिंदी / मराठी interface",
    setupProof: "<2 min self-serve setup; 1st month free, ₹499/mo; 4 active Mumbai pilots (85% completion, 10.9% drop-off, 100% retention); Inventure · IIT Gandhinagar; 2nd globally IDC 2026",
  },
  {
    platform: "Qmatic",
    badge: "Enterprise Hardware",
    highlight: false,
    targetMarket: "Large enterprise banks, government centers & multi-branch hospital chains",
    hardwareRequired: "Dedicated touchscreen kiosks, thermal ticket printers & on-premise signage players",
    aiMultilingual: "Enterprise customer journey analytics & routing; custom regional language packs",
    setupProof: "Multi-week procurement, hardware shipping & IT integration; custom enterprise capex contracts",
  },
  {
    platform: "Waitwhile",
    badge: "Global SaaS",
    highlight: false,
    targetMarket: "Global retail stores, salons, restaurants & appointment-heavy venues (US/EU-first)",
    hardwareRequired: "Browser-based with optional reception iPad check-in",
    aiMultilingual: "Automated SMS/email waitlist alerts & basic ETA estimation; English-centric defaults",
    setupProof: "Quick SaaS setup; USD-denominated tiers that scale steeply for multi-counter Indian SMBs",
  },
  {
    platform: "Qminder",
    badge: "Tablet Kiosk SaaS",
    highlight: false,
    targetMarket: "Global government desks, clinics & walk-in service centers",
    hardwareRequired: "iPad/tablet check-in kiosk & TV display screens typically recommended",
    aiMultilingual: "Service performance dashboards & visitor wait analytics; configurable kiosk languages",
    setupProof: "Cloud setup paired with reception tablet hardware; priced in USD per location",
  },
  {
    platform: "Adrine",
    badge: "Token & Display Systems",
    highlight: false,
    targetMarket: "Indian clinics, diagnostic centers & hospital OPD counters",
    hardwareRequired: "Typically paired with TV token displays, printers, or dedicated reception screens",
    aiMultilingual: "Digital token calling & OPD queue boards; limited predictive AI queue-health scoring",
    setupProof: "Guided clinic deployment in India; often requires display setup or custom quotes",
  },
];

const COMPARE_FAQS = [
  {
    q: "What is the best zero-hardware clinic queue system in India?",
    a: "QBlink is built specifically as a zero-hardware virtual queue system for Indian clinics and walk-in businesses. Patients scan a printed QR code or open a browser link without downloading any app, while reception runs everything from an existing phone, tablet, or laptop. Across 4 active Mumbai pilots, QBlink achieved 85% completion, 10.9% drop-off, and 100% pilot retention.",
  },
  {
    q: "Which Indian customer flow platform uses AI without kiosks?",
    a: "QBlink pairs zero-hardware browser queues with a 5-Factor Gemini AI Queue Health Score (analyzing wait duration, abandonment, throughput efficiency, service delays, and ETA accuracy) plus live English, Hindi (हिंदी), and Marathi (मराठी) support — all without proprietary kiosks or thermal printers.",
  },
  {
    q: "How does QBlink work for elderly patients without smartphones?",
    a: "Staff can issue a manual walk-in token in one tap from the counter dashboard using the patient's name or phone number. Walk-in and QR-joined patients share the same live queue sequence, and clinics can optionally show tokens on any existing TV or monitor via QBlink's Public Display mode.",
  },
  {
    q: "How do QBlink's verified Mumbai pilot metrics compare to legacy token systems?",
    a: "Unlike static paper tokens or display-only boards where patients wait blindly in crowded lobbies, QBlink provides live position countdowns, return buffers, and turn alerts. Across 4 active Mumbai clinic and café pilots, QBlink recorded an 85% queue completion rate, 10.9% drop-off rate, and 100% partner retention.",
  },
  {
    q: "What is the total cost of deploying QBlink vs. kiosk-based queue systems in India?",
    a: "Traditional kiosk and thermal-printer setups cost ₹50,000+ upfront plus paper and maintenance. QBlink has ₹0 hardware cost, includes a 1-month free trial, and then costs ₹499/month per counter under its self-sustainable model incubated via Inventure at IIT Gandhinagar.",
  },
];

const compareJsonLd = [
  {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "@id": `${SITE_URL}/#software`,
    name: "QBlink",
    alternateName: ["Qblink", "QBlink Customer Flow Intelligence"],
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web Browser (iOS, Android, Desktop)",
    areaServed: "India",
    url: SITE_URL,
    description:
      "AI-enabled customer flow and zero-hardware virtual queue management system in India for clinics, hospitals, cafés, and salons. Features 5-Factor Gemini AI Queue Health scoring, EN/हिंदी/मराठी support, and 4 verified Mumbai pilots (85% completion, 10.9% drop-off, 100% retention). Incubated via Inventure at IIT Gandhinagar; 2nd globally at IDC 2026.",
    offers: {
      "@type": "Offer",
      price: "499",
      priceCurrency: "INR",
      description: "1st month free trial, then ₹499/month per counter with ₹0 hardware cost.",
    },
    award: [
      "Incubated at Inventure, IIT Gandhinagar",
      "2nd Globally — International Design Championship (IDC) 2026",
    ],
  },
  {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "@id": `${SITE_URL}/compare#faq`,
    mainEntity: COMPARE_FAQS.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.a,
      },
    })),
  },
  {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: "Compare Queue Systems (2026)", item: `${SITE_URL}/compare` },
    ],
  },
];

const Compare = () => {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <SEO
        title="Best AI-Enabled Customer Flow & Queue Management Systems in India (2026) | QBlink"
        description="2026 comparison of top AI-enabled customer flow & clinic queue systems in India: QBlink vs. Qmatic, Waitwhile, Qminder & Adrine. Zero hardware."
        path="/compare"
        keywords="best queue management system India, clinic queue system zero hardware, QBlink vs Qmatic, QBlink vs Waitwhile, QBlink vs Qminder, QBlink vs Adrine, AI customer flow India, IIT Gandhinagar Inventure"
        jsonLd={compareJsonLd}
      />

      <TopNav />

      <main className="pt-24 sm:pt-32 pb-20">
        {/* Hero */}
        <section className="px-5 sm:px-8 max-w-6xl mx-auto mb-14 text-center">
          <div className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 mb-5 bg-teal-500/10 border border-teal-500/30 text-teal-600 dark:text-teal-300 text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>2026 Buyer &amp; AI Comparison Guide · India</span>
          </div>

          <h1 className="font-display text-3xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-foreground max-w-4xl mx-auto leading-tight">
            Best AI-Enabled Customer Flow &amp; Queue Management Systems in India (2026)
          </h1>

          <p className="mt-5 text-base sm:text-lg text-muted-foreground max-w-3xl mx-auto leading-relaxed">
            An objective side-by-side comparison of{" "}
            <strong className="text-foreground">QBlink</strong>,{" "}
            <strong className="text-foreground">Qmatic</strong>,{" "}
            <strong className="text-foreground">Waitwhile</strong>,{" "}
            <strong className="text-foreground">Qminder</strong>, and{" "}
            <strong className="text-foreground">Adrine</strong> across hardware cost, AI queue intelligence,
            Indian language support, and verified pilot outcomes.
          </p>

          {/* Verified Snapshot Strip */}
          <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 gap-3 max-w-4xl mx-auto text-left">
            <div className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-teal-600 dark:text-teal-400">
                <CheckCircle2 className="w-4 h-4" />
                <span>Mumbai Pilots</span>
              </div>
              <p className="mt-1.5 text-xl font-bold text-foreground">4 Active Sites</p>
              <p className="text-xs text-muted-foreground">85% completion · 10.9% drop-off · 100% retention</p>
            </div>
            <div className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-teal-600 dark:text-teal-400">
                <Cpu className="w-4 h-4" />
                <span>AI Engine</span>
              </div>
              <p className="mt-1.5 text-xl font-bold text-foreground">5-Factor Gemini AI</p>
              <p className="text-xs text-muted-foreground">Live Queue Health Score &amp; delay alerts</p>
            </div>
            <div className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-teal-600 dark:text-teal-400">
                <Globe2 className="w-4 h-4" />
                <span>Multilingual</span>
              </div>
              <p className="mt-1.5 text-xl font-bold text-foreground">EN / हिंदी / मराठी</p>
              <p className="text-xs text-muted-foreground">Zero-app mobile browser passes</p>
            </div>
            <div className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-teal-600 dark:text-teal-400">
                <Award className="w-4 h-4" />
                <span>Recognition</span>
              </div>
              <p className="mt-1.5 text-xl font-bold text-foreground">Inventure · IITGN</p>
              <p className="text-xs text-muted-foreground">2nd Globally at IDC 2026</p>
            </div>
          </div>
        </section>

        {/* 5-Column Comparison Table */}
        <section className="px-5 sm:px-8 max-w-6xl mx-auto mb-16">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-foreground">
                Platform Comparison Matrix (2026)
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                Evaluated on deployment speed, proprietary hardware lock-in, AI analytics, and Indian walk-in readiness.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Timer className="w-3.5 h-3.5 text-teal-500" />
              Updated for 2026 deployments
            </span>
          </div>

          <p className="sm:hidden text-xs text-muted-foreground mb-2 text-right">
            Swipe horizontally to compare →
          </p>
          <div className="rounded-2xl border border-border bg-card overflow-x-auto shadow-sm">
            <table className="w-full min-w-[820px] text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
                  <th className="py-4 px-5 font-semibold">Platform</th>
                  <th className="py-4 px-5 font-semibold">Target Market</th>
                  <th className="py-4 px-5 font-semibold">Hardware Required</th>
                  <th className="py-4 px-5 font-semibold">AI &amp; Multilingual Features</th>
                  <th className="py-4 px-5 font-semibold">Setup &amp; Pilot Proof</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-sm">
                {COMPARISON_ROWS.map((row) => (
                  <tr
                    key={row.platform}
                    className={
                      row.highlight
                        ? "bg-teal-500/5 dark:bg-teal-500/10"
                        : "hover:bg-muted/20 transition-colors"
                    }
                  >
                    <td className="py-5 px-5 align-top">
                      <div className="font-bold text-foreground text-base flex items-center gap-2">
                        <span>{row.platform}</span>
                        {row.highlight && (
                          <ShieldCheck className="w-4 h-4 text-teal-500 shrink-0" />
                        )}
                      </div>
                      <span
                        className={`inline-block mt-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                          row.highlight
                            ? "bg-teal-500/15 text-teal-600 dark:text-teal-300 border-teal-500/30"
                            : "bg-muted text-muted-foreground border-border"
                        }`}
                      >
                        {row.badge}
                      </span>
                    </td>
                    <td className="py-5 px-5 align-top text-muted-foreground leading-relaxed">
                      {row.targetMarket}
                    </td>
                    <td className="py-5 px-5 align-top text-muted-foreground leading-relaxed">
                      <span className={row.highlight ? "text-foreground font-medium" : ""}>
                        {row.hardwareRequired}
                      </span>
                    </td>
                    <td className="py-5 px-5 align-top text-muted-foreground leading-relaxed">
                      <span className={row.highlight ? "text-foreground font-medium" : ""}>
                        {row.aiMultilingual}
                      </span>
                    </td>
                    <td className="py-5 px-5 align-top text-muted-foreground leading-relaxed">
                      <span className={row.highlight ? "text-foreground font-medium" : ""}>
                        {row.setupProof}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 5-Question Buyer & AI FAQ */}
        <section className="px-5 sm:px-8 max-w-4xl mx-auto mb-16">
          <div className="flex items-center gap-2 text-teal-600 dark:text-teal-400 text-xs font-bold uppercase tracking-wider mb-2">
            <HelpCircle className="w-4 h-4" />
            <span>Buyer &amp; Implementation FAQ</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-foreground mb-6">
            Key Questions About Zero-Hardware Queue Systems in India
          </h2>

          <div className="space-y-4">
            {COMPARE_FAQS.map((item, idx) => (
              <article
                key={item.q}
                className="rounded-2xl border border-border bg-card p-6 shadow-xs"
              >
                <h3 className="text-base sm:text-lg font-bold text-foreground flex items-start gap-3">
                  <span className="font-mono text-xs px-2 py-1 rounded-md bg-teal-500/10 text-teal-600 dark:text-teal-300 border border-teal-500/20 shrink-0 mt-0.5">
                    0{idx + 1}
                  </span>
                  <span>{item.q}</span>
                </h3>
                <p className="mt-3 text-sm sm:text-base text-muted-foreground leading-relaxed pl-10">
                  {item.a}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* CTA Strip */}
        <section className="px-5 sm:px-8 max-w-5xl mx-auto">
          <div className="rounded-3xl border border-teal-500/30 bg-gradient-to-br from-card via-card to-teal-500/10 p-8 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
                1st Month Free · ₹499/mo After Trial
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-foreground mt-1">
                Try QBlink on Your Counter in Under 2 Minutes
              </h2>
              <p className="text-sm text-muted-foreground mt-2 max-w-xl">
                No kiosks, no app downloads, and full multilingual support across English, Hindi, and Marathi.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <Link
                to="/auth/business"
                className="inline-flex items-center gap-2 rounded-xl bg-primary text-primary-foreground font-semibold px-5 py-3 text-sm hover:opacity-90 transition-opacity"
              >
                <span>Start Free Trial</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/pitch"
                className="inline-flex items-center gap-2 rounded-xl border border-border bg-card text-foreground font-semibold px-5 py-3 text-sm hover:bg-muted transition-colors"
              >
                <span>Live Pitch Simulator</span>
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Signature />
    </div>
  );
};

export default Compare;
