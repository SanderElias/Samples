# Loading... please wait.

Performance is something we discuss a lot. We want our applications to be fast
and responsive. According to the grapevine, if our app doesn't load in a few
seconds, users will leave.

Heck, we even created our own holy grail:

> Every app must load in under 100ms, never fall below 60fps, and feel buttery
> smooth. Also, it must respond to every user interaction in under 50ms.

Now, let's be honest about physics for a second: on a cold initial load over a
real network, DNS, TLS, and a single round trip can already eat those 100ms.
Treat that part as a north star for warm loads and route transitions. The rest
of it (steady 60fps, sub-50ms interactions, buttery smooth UI) is wholly
possible. It takes attention to detail, measuring, and optimizing. I have
brought this mindset to quite a few teams, and they were able to get there. It
is not easy, but it is worth it. That is how you build apps users actually love
to use.

## But first things first

The above is a great goal to strive for, but before we even think about
optimizing for performance, we need to make sure our app actually works. It
needs to be functional and meet the needs of our users. Honestly, a lot of apps
out there forget that part. They get so focused on performance metrics that they
forget users are just trying to get their job done.

Then there is the fact that performance can mean very different things to
different people. And it can be very different from one app to the next.
For most teams, the most important performance metric seems to be "developer
velocity". How fast can we ship features? How fast can we fix bugs? How fast can
we iterate? And that is a very valid metric. If we can't ship, fix, or iterate,
our app is not going to succeed.
Turns out, though, if you put the whip to your developers, they will start
cutting corners. In most cases those corners are very costly, especially in the
context of our "holy grail".

Next up: the "holy grail" is aimed at public-facing apps trying to sell
something. The internal line-of-business app you are building might have very
different priorities. Should you just ignore performance in that case? No, of
course not. Just be realistic about what matters for _your_ app, and don't chase
metrics that don't move the needle for your users.

You must have a performance talk with your team and include all stakeholders in
the discussion. Start by defining what performance means for your app. Make a
list of goals and non-goals. Then set up tooling that measures those goals, and
make sure you don't merge anything that violates them. When it turns out you
can't meet a goal, inform all stakeholders and adjust it together.

Also, short-term and long-term performance goals can be very different.
When your short-term goal is "optimize velocity", be aware that "fixing"
performance later is going to be a lot more expensive. Not just because of the
technical debt you pile up, but because you are building a culture of cutting
corners. And a culture is way harder to refactor than code.

As with all things in life, it is about finding balance. Easy to write, hard to
do.

## What kinds of performance are there?

The list is endless, so here are a few common ones:

- Load time: The time it takes for the app to be ready to use.
- Responsiveness: The time it takes for the app to respond to user interactions.
- Memory usage: The amount of memory the app uses.
- CPU usage: The amount of CPU the app uses.
- Network usage: The amount of network bandwidth the app uses.
- Battery usage: The amount of battery the app uses.
- Feature-to-feature switching: The time it takes to switch from one feature to another.

For all of those, there is a _very_ simple rule: less is more.
Most of them come down to one common habit: **ship less JS**.
Moderation is key, especially when it comes to JavaScript. (And before you write
or install more JS, check if you can just [use the platform](/blog/use-the-platform)
instead.)

### That feels arbitrary

Yeah, it is. Also, it is only looking at the frontend part of your app. We tend
to forget that the frontend is _not_ the whole story. The backend is even more
important. When your API calls take 5 seconds, there is _nothing_ you can do in
your frontend to make your app fast. You can only fake perceived performance so
far. Include your backend in your performance goals and measure it too. Also
realize that scalability is a performance metric, and it depends way more on
your backend than on your frontend.

Here is a small overview of things to monitor on your backend:

- API response time: The time it takes for your API to respond to a request.
- Database query time: The time it takes for your database to respond to a query.
- Server CPU usage: The amount of CPU your server uses.
- Server memory usage: The amount of memory your server uses.
- Server network usage: The amount of network bandwidth your server uses.
- Server disk usage: The amount of disk space your server uses.

Again, less is more. Even on "serverless" architectures those numbers matter.
Perhaps even more, because you are paying directly for every millisecond and
megabyte. Don't leave them out of your monitoring.

### Do you have more data?

Sure, I have heaps of data. Which brings me to the performance of data.
Yes, there are performance metrics for data too, beyond just API timings.
List time:

- The total amount of data you are sending to the client.
- The number of rows you are requesting.
- The number of columns you are requesting.
- The number of API calls you make.

Again, less is more. This is even more of a balancing act than the other kinds
of performance. Requesting all data upfront is the easiest way to make your app
feel fast, and also the easiest way to make it grind to a halt. Huh? Well, while
building the app, your test dataset probably has a couple of hundred rows.
Fetching everything in one shot is super fast, because it is just 1 request.
Once production hits 100K rows, the wheels fall off. Client memory fills up,
parsing all that JSON takes its toll, and all those megabytes still have to
travel over the wire first.

> [!NOTE] Requesting all data upfront is a very common antipattern. It often sneaks in through a naive take on the [smart/dumb component pattern](/blog/dumb-and-dumber): the smart component fetches everything at the top and passes it all down to dumb components. Easy to build with test data, painful once your data grows.

> [!TIP] ProTip: First, paginate or virtualize long lists so you only render what the user can actually see. Then, only load the data needed for the component at hand. For a list, let the backend handle sorting and filtering, and just fetch the IDs (or lightweight summaries) for the current page or viewport. Hand those IDs to the child components so each one can load the details it actually needs.

> [!TIP] Bonus tip: Worried about the number of API calls (the classic N+1 problem)? Put a cache or batching layer in your data layer. Fetching efficiently shouldn't be the component's job; the component should just ask for the data it needs, without caring how it gets fetched.

There is a real trade-off here. Fetching a page of IDs and letting each child
fetch its own item means more requests unless you batch or cache them. Most
backends support batch endpoints (or you can add one), so a thin data layer can
handle batching and caching behind the scenes. On the flip side, there _are_
cases where fetching a full dataset upfront makes sense, though far fewer than
people think.

Note that I'm mostly talking about rows here, not ignoring columns. In most
databases, fetching partial records isn't worth the extra fuss. Once you are
dealing with a table that has 1000 columns, that equation flips fast, and
selecting only the columns you actually need starts paying off big time.

Side note: When you need a short list out of a table with only a few columns,
reading all of it in one request is completely fine. Again, it's a balancing
act.

> Finding the sweet spot for your application is key.

## Jeez, that's a lot

Yup. Sorry. And I have not even scratched the surface. This is just the tip of
the iceberg. I didn't even talk about _how_ to collect these metrics, or how to
decide which ones matter most for your app. Still, I hope this gives you a solid
grounding on the topic.

Mostly, I hope you start to see that performance is not a stand-alone topic.
Read a few more of my articles (like [What is data](/blog/what-is-data),
[DRY, KISS, YAGNI, ASAP](/blog/dry-kiss), or [Code/Style guidelines](/blog/code-guidish))
and you will notice the same theme: building good applications takes a holistic
view, not just chasing the problem of the week. You need to see the whole
picture and how the pieces fit together. Only then can you make informed
decisions about performance.

## Conclusion

Performance is not a single number, and it is definitely not a frontend-only
problem. It is a set of trade-offs across your users, your team, your backend,
and your data. You can get surprisingly close to that "holy grail", as long as
you decide up front what "fast" actually means for _your_ app and bake measuring
it into how you ship.

If you only take away a few things from this:

- Talk to your stakeholders first. Agree on explicit goals and non-goals.
- Measure what you care about, and let tooling and merge checks guard the line.
- Look end-to-end: a slow backend will beat every frontend trick you know.
- On the frontend, less is more: **ship less JS**.
- With data, less is also more: fewer rows, fewer columns, fewer bytes. Load what you need, when you need it.

Most of all, watch the culture you build. Chasing "velocity at any cost" in the
short term tends to create performance debt (both technical and cultural) that
is very expensive to pay back later. Finding the balance isn't easy, but it is
the difference between an app that merely _works_ and an app people actually
enjoy using.



...Done! Dang it, I blew the 50ms budget.
