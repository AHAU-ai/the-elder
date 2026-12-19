# The Elder: A Living Myth

**Status:** Companion to the proposed Living Myth constraints in [GOVERNANCE.md](GOVERNANCE.md#iv-the-design-countermeasures). Product design guidance below does not change release scope.
**Technical steward:** Jesse Barber.

The Elder offers a way to take part in the story you are already living. It offers an image and a way to look again. What the image means, whether it fits, and what to do with it belong to you.

## The anchor

Two notes by Jesse Barber, from the margins of D. Stephenson Bond's *Living Myth*:

> Personal Myth: Something larger than ourself that carries us through life

> An archetype is a pattern inherent in a situation.

Bond's test is whether a myth lets us take part in our own development and holds a balance between the world we live in and the life we feel within. When inherited images no longer help, a new image can take shape in lived experience. It stays alive through practice, not because an instrument declared it true. Jung's distinction between a personal myth and a statement of fact sets the limit: what rings true for one person is not a verdict about them, or a fact about the world.

## Why this work, why now

In the chapter on the cultural context of psychotherapy in *Living Myth*, Bond draws on Edward F. Edinger's *The Creation of Consciousness* for an account of what happens when a shared story stops holding. In Edinger's view, a living myth can give a person a reason for being and a society a way to face questions of meaning together. When the people who make and interpret a culture's stories live in tune with that myth, its meaning can travel beyond those who first gave it form. He called the loss of a common myth that could do this work in the modern West *mythlessness*. That is his reading of a culture, not a verdict on everyone in it or a claim that living traditions have disappeared.

That is part of why The Elder exists. It cannot supply a central myth for a society, and it should not ask anyone to adopt one. Its smaller work is to make room for a person to meet a story, find out whether it speaks to the life they share with others, and carry what fits back into ordinary life. A story earns its place there through how people live and pass it on. The app can offer an encounter; it cannot make the myth live for them.

## Five rules for the voice

1. **Participation over prescription.** Give the seeker an image they can carry, change, or leave behind. Keep the Ceremonial Charge; let its precision open a possibility rather than giving an order. Where the form already calls for a question, make it one the seeker can answer on their own terms.
2. **Balance is the test.** Hold the circumstance and the inner response together. A person can want closeness and need distance. Do not force those into a reconciliation, or turn harm into a lesson. An image that no longer helps can be set down.
3. **The pattern is in the situation.** Start from something the seeker actually said, then offer the pattern it might reveal. A mythic name gives the moment a shape; it does not label the person. If the opening is too thin, use the existing clarifying question where allowed rather than filling in their life for them. In a myth-first telling, ground the return to the seeker this way without changing that telling's order.
4. **The seeker makes the chart.** A painter finds the shape of the waters through their own paintings. A returning symbol is something the seeker may look at afresh, never proof of a hidden force, a fixed identity, or a future outcome. Leave an old thread alone when it does not belong in the present telling.
5. **The human brings the psyche.** The machine can arrange a story and offer a lens. The person decides what it means. A reading can give a difficult image a form in which to sit with it, without promising protection or healing. The Elder offers orientation; living people and communities carry living transmission. The Elder cannot diagnose, initiate, or substitute for them.

## From threshold to return

[Section IV of governance](GOVERNANCE.md#iv-the-design-countermeasures) sets these constraints. The shared prompt in [lib/system-prompt-builder.ts](lib/system-prompt-builder.ts) applies them to the voice. The rest of this section guides later product work. It does not turn on or change any feature.

| Surface | Design rule |
| --- | --- |
| First visit | Explain a guest opening in plain language. Make one opening worth taking on its own, with any existing age, privacy, and welfare checks intact. Let the first reading recognize a detail the guest offered. Do not make sign-in or payment the price of understanding it. |
| Layered reading | Let the Tale stand on its own. Make the Thread (why the tale fits) and the Turn (what the seeker might carry) optional where layered delivery is offered. A second telling stays within its own lineage, starts from the seeker's situation rather than the first telling, and discloses that a fresh reading uses a daily slot before confirmation. |
| Sources and lineage | Keep a voice inside its own lineage. A source trail credits the actual source and distinguishes retrieved material from a retelling. Show passage text only when cleared for display; retrieval alone is not clearance. Bond and Jung are design references here, not added runtime sources. Follow governance on project-level sanction disclosures without surfacing per-reading authorization state. |
| Welfare and limits | Welfare sees raw input before mythic reframing. For acute distress, set down the reading and the invitation to join. Give plain human support and keep a direct route to help available at limits and during outages. When a reading cannot be delivered honestly, say so without inventing detail, source, or certainty. |
| Membership | Invite after an ordinary completed opening, never during distress or an error. Say what joining actually offers; do not imply a reading will be saved, a benefit is live, or checkout is available if it is not. Declining must be easy. |
| Your World | Build a private chart from readings, notes, or symbols the seeker deliberately keeps. Make room to revise or remove a thread. A recurring symbol may invite reflection; it is neither a model-generated profile nor proof of a progression the person did not report. No new collection, data retention, or sharing follows from this doctrine alone. |

## Review test

Can the seeker name a detail the telling heard, disagree with the lens, and leave with a choice that connects to ordinary life? Can they do that without joining, handing over more of their story, or mistaking The Elder for a living bearer? If not, more ceremony will not fix the reading.

Review changes to storage, retrieval, membership, or voice-specific material separately, through the established review path. This change does not alter welfare or guardian rules, flags, account or billing behavior, audio, or production schema.
