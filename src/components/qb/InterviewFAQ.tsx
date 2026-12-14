import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import BorderGlow from "@/components/reactbits/BorderGlow";
import GlassSurface from "@/components/reactbits/GlassSurface";

const qa = [
  { q: "Do customers need to download an app?", a: "No. They scan a QR code or open a link. Whatever browser is already on their phone is enough." },
  { q: "Do businesses need any special hardware?", a: "None. Qblink runs entirely in the browser — any phone, tablet, or laptop works." },
  { q: "Can customers join the queue remotely?", a: "Yes. From home, from the car, from down the street. They just need the link." },
  { q: "How does the wait estimate work?", a: "It's calculated from your average service time and their position, and it updates live as the queue moves." },
  { q: "Are walk-ins and digital joiners handled together?", a: "Yes. Staff can add walk-ins into the same queue — one honest flow, no favouritism." },
  { q: "Does it support multiple counters?", a: "Yes. Route customers across counters from a single dashboard." },
  { q: "Is Qblink free to use?", a: "Yes — start with a full 1-month free trial (and free during early access). Afterward, one simple plan at ₹799/month for unlimited counters and customers." },
  { q: "How fast is setup?", a: "Under two minutes from account to first queue. No training, no onboarding call required." },
];

export const InterviewFAQ = () => {
  const [open, setOpen] = useState(0);
  return (
    <section className="relative deep-surface py-12 sm:py-24" aria-label="Interview">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-24">
        <h2 className="font-display text-3xl sm:text-5xl text-cream leading-tight max-w-2xl">
          Interview with the product, edited for length.
        </h2>

        <BorderGlow
          backgroundColor="#0d1b2e"
          borderRadius={24}
          glowColor="180 54 54"
          colors={["#51c2c2", "#10637f", "#f4f2eb"]}
          surfaceTheme="dark"
          className="mt-8 sm:mt-14"
        >
          <GlassSurface
            width="100%"
            height="auto"
            borderRadius={22}
            backgroundOpacity={0.04}
            opacity={1}
            blur={12}
            displace={0.25}
            distortionScale={-100}
            className="!border-0 p-4 sm:p-10"
          >
            <div className="w-full space-y-6 sm:space-y-8">
          {qa.map((row, i) => (
            <div key={i} className="border-b border-glow/15 pb-6 sm:pb-8 last:border-b-0 last:pb-0">
              <button
                onClick={() => setOpen(open === i ? -1 : i)}
                className="w-full min-h-[44px] text-left grid grid-cols-[auto_1fr_auto] gap-3 sm:gap-6 items-baseline py-1"
                aria-expanded={open === i}
              >
                <span className="font-mono-caps text-glow/70 text-[11px] sm:text-xs">Q · 0{i + 1}</span>
                <span className="font-display text-lg sm:text-2xl text-cream leading-snug italic">
                  {row.q}
                </span>
                <span className="font-mono-caps text-glow/60 px-1">
                  {open === i ? "–" : "+"}
                </span>
              </button>
              <AnimatePresence initial={false}>
                {open === i && (
                  <motion.div
                    key={`answer-${i}`}
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                    className="overflow-hidden"
                  >
                    <div className="grid grid-cols-[auto_1fr_auto] gap-3 sm:gap-6 mt-4 sm:mt-6">
                      <span className="font-mono-caps text-cream/40 text-[11px] sm:text-xs">A ·</span>
                      <p className="text-cream/75 leading-relaxed text-sm sm:text-lg">{row.a}</p>
                      <span />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ))}
            </div>
          </GlassSurface>
        </BorderGlow>
      </div>
    </section>
  );
};