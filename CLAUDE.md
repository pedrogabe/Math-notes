# Where I want to get to
I want an app similar to the math notes that Apple provides natively nowadays, eventually even improved. But I really want to learn from the process and understand how it works. For that, I want you to write me a pedagogical book, in parallel with the app's code, that tells and explains how it works.
In addition, record the prompts that cause changes in the code in an md file in the CHANGELOG folder, with a separator between each prompt.

# About the book
Maintain good didactic practices, include code snippets, diagrams, and analogies.
Anecdotal narrative, in the style of "while thinking about how to try to solve this part, I ran into this problem. The first thing I thought of was such-and-such, but then I realized I was going to face X problem. Until I arrived at the solution:".
The book must be in a markdown format that I can later convert using pandoc.
The book must be in a file inside "The story" folder.

## What to explain
We assume the reader has programming knowledge: they know concepts like variables, OOP, the syntax of simple languages. Therefore, there's no need to dwell on basic flows like removing spaces from a text input. The idea is to understand the algorithms and complex structures that allow parsing text to convert it into variables and work with them.

# About the app
The architecture must be scalable, knowing that it will grow in the complexity of elements to parse and supported calculations.
The repo must be well structured to contain multiple wrappers that execute the logic, e.g.: terminal + persist notes in files, web + persist notes in the browser's localStorage, mobile + persist notes in files
All code must be in english, until internationalization is included. Even then, only user facing strings can be translated.
