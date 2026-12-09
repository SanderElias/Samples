# Aria oh aria..

With my best tenor voice: Nessun dorma....
...
What, not about Turandot?, not even a little bit off Puccini? darn,
Well, I tried, but apparently I'm supposed to talk about web-aria stuff here ;)
More specific, Angular aria.  So, lets do that again:

## Accessibility. 

Or, as we prefer to write it a11y. the part of our user-interfaces that make our creations available to a wider audience. The one part that you can never get right, right?
Not going to explain why we need it, there are enough articles around about that. For most sites its mandatory by law these days anyway.
Let me just state something that's quite often overlooked. If you do a11y right, your site is all of the sudden much more AI friendly too. An AI profits from sites that prefer semantic HTML and add the correct a11y attributes, it makes it much easier for it to process. That might be a net gain or loss, I'll leave that up to you, the reader.

That “you can never get it right” bit? Not entirely true, but it is tricky. What helps one person can hinder another. There are different kinds of color blindness, for starters; a color choice that helps one reader can push another past the contrast boundary. So one universal set of fixes won’t do. Personal themes aren’t just decoration: font and color settings can be the difference between a usable page and accidental Dada. And no, slapping on a few ARIA attributes doesn’t mean you’re done. But I digress. Back to Angular.

# Angular aria.

this is a new(ish) addition to the official Angular toolbelt. It landed in V21 as developer preview, and was promoted to stable in [V22](https://blog.angular.dev/announcing-angular-v22-c52bb83a4664).  
It comes into play when you want to build your own accessable reusable components. It helps with keyboard navigation, screen readers, and right-to-left to name a few. 
Its a set off headless directives. That means you can bring your own html/component and css for styling, and leave a large portion of the a11y to this part of Angular. 
Right now there are 12 helpers in three catagories. 

# Search and selection.

Well the catagory gives it away. in here we have, autocomplete, Listbox, Select, multiselect and combobox. 
When building forms with more advanced use-cases, this is the place to go. Its probably easier to use one of those, and start from scratch on any of those, as trying to adapt whatever component your library of choise has. You know when. You have this library, and need a multiselct, but design has come up with something that need to change one off the deeply hidden style choiches of the lib. You need to destruct the component, and patch it up, which probably break on every release of the lib. 
AA (formerly known as Angular Aria, not the drinking thing) has you covered. it does the heavy lifting for you, you just add a smitten of basic HTML and css, which you fully controll, and will only break when you intend to (euhm. well you get the drift.)

A sample speaks volumumes

