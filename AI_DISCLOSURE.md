# AI Use Disclosure

**Nidhi Vallabhaneni**

I used Claude Code, an AI coding assistant, for parts of this project. It helped me add a 300 ms debounce to the club search page so the app waits until the user stops typing before it searches, instead of sending a request on every keystroke. It also helped with the timezone handling for deadline notifications. Our deadlines are stored as dates without a time or timezone, so the server sends a slightly wider range of dates, and the browser checks which deadlines are actually due within 48 hours based on the student's own clock. Finally, it helped me build the setting that lets students turn deadline notifications on or off. That included a `student_settings` table where notifications are on by default, and an API route to save the choice. I reviewed and tested the code it suggested and made sure I understood how each part works before adding it to the project.
