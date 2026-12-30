# Patch Notes for Civilization: AI Edition

AI is changing our field as we speak. It's not _going_ to; it is _doing it right now!_ Earlier in 2026, it hit a genuine growth spurt. From a tool that was promising to be useful, it crossed over into a tool that is actually more than useful.

I'll be honest up front: I have deeply mixed feelings about this. I love what LLMs currently enable, and I dread it at the same time. Both of those things are true at once. In this article, let's look at what actually changed, sit with that duality for a bit, and figure out what practical handles we still have. I started writing this article in spring 2026. I threw away quite a few versions. The duality kept wrecking the article. It's now winter 2026, and the duality became clearer to me, so I decided to make it explicit and finally hit publish.

## Bubble, or Boom?

Really, you tell me. For a long time, I was firmly in the bubble camp. I've used AI tools since their early days, and while they got steadily more impressive, they always felt like a toy to me. Not because they were unusable, but because the quality of the output was nowhere near ready. They could handle minor tasks, sure, but as soon as a task needed real substance, they fell apart. The failure rate was high, and the mistakes were sometimes catastrophic.

Then 2026 rolled around, and it felt like a switch was flipped. Suddenly, the quality of the output jumped. AI could tackle much more complex tasks, and the failure rate dropped drastically. It felt like it had learned how to learn. I expected this to happen eventually, just not on this timeline. We had to recalibrate our expectations: what I thought was years away was here within months. Whether that pace holds is another question. When I started this article, LLMs were getting _much_ better by the week. Lately, the jumps seem to be getting smaller. Did the tech peak already? Are we plateauing? Did we hit a small speed bump? I don't know, I really don't know. But it's not only the capabilities that changed—the ecosystem around it evolved too.

By the way, I know there was no actual magic _switch_ that flipped. It was a stack of incremental improvements combined with us finally figuring out how to use these models—and the tooling around them catching up. I hate doing the buzzword thing, but there is no real way around it here: agentic workflows, prompt engineering, MCP servers and clients, Skills, Memories—the list goes on. A lot of those pieces snapped into place in early 2026. I've heard people put it like this: first it was community college level, and suddenly it's walking around with a PhD.

Back to the premise: bubble or boom? I suspect it's both. The financial hype can still pop while the underlying capability keeps changing how we work. Will the bubble burst, or just slowly deflate? I don't know. What I _do_ know is that the capability jump isn't getting un-invented. Ignoring it is no longer a viable option.

## What does it mean for us?

Well, something we as developers are supposed to be used to: change. Once more, we are in the middle of a paradigm shift. Although this one feels different—_very_ different. Where previous shifts I've lived through felt like a stiff breeze, this one feels more like a storm.

I won't pretend everything is sunshine and rainbows. Real disruption is happening, roles are shifting, and some people are going to get caught in the crossfire. There's already more than enough gloom and doom on the internet, though, so I'm not going to camp out there. We can't keep dwelling on the parts we can't change.

Are there silver linings? Yes, of course.

First off, none of us is _that_ far ahead—we are all learning this together. Secondly, right now, an LLM is a tool that is great at solving the **how**, limited at the **what**, and mostly helpless at the **why**. Why? Because the _why_ still needs context, judgment, taste, and accountability. (Yes, I hear the quiet voice in the back of my head pointing out that I said _"right now"_—that's the dread side of the duality checking in.)

There is more. Even the sharpest LLMs still cannot run genuinely complex engineering work completely on their own. For really complex tasks, you don't only need to know the fields you're working in—you also need genuine curiosity and creativity. And the hallucination problem is not going away. Notice the period there? Take a look at [OpenAI admits AI hallucinations are mathematically inevitable](https://www.computerworld.com/article/4059383/openai-admits-ai-hallucinations-are-mathematically-inevitable-not-just-engineering-flaws.html). That's just one article, but there is plenty of solid research pointing in the same direction. Not every finding is a victory lap for AI—and that's actually useful news. Knowing the real limits of a tool is how you learn to work with it instead of getting burned by it.

## The Catch-22

Here is the knot I keep coming back to.

Our jobs are shifting toward _directing and checking_ output, and away from typing every line of code by hand. On paper, that sounds like a promotion. In practice, there is a strange Catch-22 sitting right in the middle of it:

**To reliably check/build AI-generated code, you have to understand programming deeply enough that you could have built it yourself.**

You can't spot a subtle race condition, a leaky abstraction, a security hole, or a confident, mathematically inevitable hallucination in a domain you don't actually understand. Experienced developers built that radar the hard way—by writing the boring code, breaking production, chasing weird bugs, and feeling the pain of bad abstractions six months later.

So what happens when the tool takes over the exact "easy" and repetitive tasks that used to be the training ground?

- How does the next generation of developers build real intuition if they skip the reps?
- And honestly, it's not just a junior developer problem. Even seasoned developers can get rusty fast if they slip into rubber-stamping plausible-looking diffs all day.

I'm not the only one worried about this. In [When Everything Has Changed, What Do We Do Next?](https://css-tricks.com/when-everything-has-changed/), Andy Bell points to published studies on cognitive decline and the widening skills gap. His take: if AI tools do everything for you, you no longer get "the repetitive reinforcement that writing code every day gives you." His advice is to keep your skills sharp on purpose and to build things by hand.

I don't have a neat answer to this. Nobody does yet. Maybe learning to program becomes a bit like learning mental math after calculators arrived—or flying manually when autopilot exists. You still have to practice without training wheels on purpose, because the day the autopilot gets confused is the exact day you need to know how the plane actually flies.

It's an uncomfortable tension, and pretending it isn't there won't solve it.

## My coping mechanism: building AI-Mate

When the big picture gets too noisy—all hype on one side, all doom on the other—I fall back on the one thing that has always kept me grounded as an engineer: **getting my hands dirty.**

As I do whenever I want to really understand something, I built my own version. I created a small agentic assistant, named it **AI-Mate**, and gave it a pirate-themed personality (because if we're living through a civilization-level shift, it might as well talk like a pirate). I hooked it up to the log files of my smart home, wired it up so it could message me over WhatsApp and SMS, made sure it ran completely on my own hardware, and locked down the security.

Was it a grand solution to the future of software engineering? Of course not. It was a way to learn about agents and to peek under the hood of all this stuff—a way to turn an abstract, slightly scary wave into something concrete sitting on my desk that I could poke, break, and reason about. These days it isn't in daily practical use, but I still come back to it every now and then to add or tweak things. Once local AI gets more real—through cheaper hardware, models that need less memory and compute, or both—I'll probably bring it back into full use.

And I learned a ton doing it (while still feeling like I'm barely dipping my toe in). Most notably, running models locally hits a very real hardware wall right away. It's all about dedicated memory, and right now that is prohibitively expensive. There's no point throwing exact hardware numbers in here—they age so fast they'd be stale before I hit publish. That bottleneck will move too, just not as fast as the software side.

More importantly, building **AI-Mate** gave me practical handles again. When you build something small and real with this tech, it stops being a mythical monster or a magic wand. You feel firsthand where it's genuinely awesome, where it's clumsy, where security boundaries actually matter, and where you—the human—still have to steer.

It also proved once again that my personal rule still holds: **I won't use things I can't understand for things I'm responsible for.** These days I do both. I use AI where it helps, and I still build things by hand, so I can keep checking what it gives me.

## Patch Notes for Developers (v2026)

I started this post with a joke about patch notes for civilization, so let's actually end with a realistic changelog for us developers:

- **Added:** A ridiculously fast collaborator for the _how_. Great for prototyping, wiring up glue code, exploring unfamiliar APIs, and turning weird weekend ideas (like a pirate smart-home assistant) into working software.
- **Changed:** The shape of the job. Less typing boilerplate from scratch; more defining the _what_ and _why_, shaping context, and reviewing output with a skeptical eye.
- **Deprecated:** Treating AI like a passing toy you can safely ignore. (Also deprecated: quoting AI hardware prices or benchmarks in blog posts.)
- **Known Issues (`wontfix`):** Hallucinations are mathematically baked in. Complex systems still break without human judgment. The learning Catch-22 is still wide open.
- **Workaround:** Hold the duality. Enjoy what these tools unlock without turning off your critical thinking—and don't burn all your energy worrying about the macro stuff you can't control. Pick a small, concrete problem, build something with it yourself, and keep your fundamentals sharp.

The patch is already live. Might as well read the docs and figure out how to play the new version.

