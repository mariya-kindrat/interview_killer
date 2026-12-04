import type { Question, QuestionKind, QuestionSet, Topic } from "@/domain/types";

type Seed = [key: string, prompt: string, answer: string, points: string[]];

function topic(
  partId: string,
  slug: string,
  title: string,
  position: number,
  kind: QuestionKind,
  seeds: Seed[],
): Topic {
  const id = `demo-t-${slug}`;
  const questions: Question[] = seeds.map(([key, prompt, referenceAnswer, keyPoints], i) => ({
    id: `demo-q-${key}`,
    key,
    topicId: id,
    prompt,
    referenceAnswer,
    keyPoints,
    kind,
    position: i,
    archived: false,
    version: 1,
  }));
  return { id, partId, title, position, archived: false, questions };
}

const javascript = topic("demo-p-technical", "javascript", "JavaScript", 0, "technical", [
  [
    "js-closures",
    "What is a closure in JavaScript?",
    "Say I am building the click counter in my recipe app. I make a function that creates a count variable and returns a small function that adds one. Even though the outer function already finished, each click still updates that same count. That is a closure: the small function carries its surroundings with it.",
    ["Function plus its lexical scope", "Keeps access after the outer function returns", "Useful for private state"],
  ],
  [
    "js-let-const-var",
    "What is the difference between var, let and const?",
    "I use const by default and let when a value must change. Both are block scoped. var is function scoped and gets hoisted, which causes surprises, so I avoid it. And const does not freeze an object, it only stops me from reassigning the name.",
    ["var is function scoped", "let and const are block scoped", "const blocks reassignment, not mutation"],
  ],
  [
    "js-event-loop",
    "How does the event loop work?",
    "If I log A, set a timeout that logs B, and resolve a promise that logs C, I see A, then C, then B. A runs right away. The timeout callback has to wait in line until the current code is finished. The promise callback also waits, but promises get a faster line, so C comes before B. The event loop is what keeps checking those lines.",
    ["Single call stack", "Task queue and microtask queue", "Microtasks run first"],
  ],
  [
    "js-promises-async",
    "Explain promises and async/await.",
    "In my recipe planner I call fetch to load the saved recipes. That call gives back a promise right away, and the data arrives later. With await, I write const response = await fetch, and the function pauses there while the rest of the page keeps working. If the request fails, the error lands in a catch block, where I show a message.",
    ["Three states", "async functions return promises", "Error handling with try/catch"],
  ],
]);

const react = topic("demo-p-technical", "react", "React", 1, "technical", [
  [
    "react-state-props",
    "What is the difference between state and props?",
    "Props are the data a parent gives to a component, and the component should not change them. State is data the component keeps itself, like an input value. When state changes, React renders the component again.",
    ["Props flow down, read only", "State is owned and changeable", "State updates cause re-renders"],
  ],
  [
    "react-useeffect",
    "When should you use useEffect, and when should you not?",
    "I use useEffect when a component has to talk to something outside React, like a subscription or a fetch, and I clean up when it unmounts. If I can calculate a value while rendering, I do that instead of storing it in state with an effect.",
    ["Synchronize with external systems", "Cleanup function", "Do not use it for derived values"],
  ],
  [
    "react-keys",
    "Why do list items need a key?",
    "React uses the key to know which item is which when the list changes. If I use a stable id, React moves or removes the right item. With an index as the key, an input could keep its text but end up on the wrong row after a reorder.",
    ["Identify items between renders", "Use stable ids", "Index keys break on reorder"],
  ],
  [
    "react-server-components",
    "What are Server Components and why use them?",
    "A Server Component runs on the server, so it sends HTML and no extra JavaScript for itself. It can read from the database directly. I only mark a component with use client when it needs state, effects or browser features, like a click handler.",
    ["Render on the server", "Smaller client bundle", "Client components only when needed"],
  ],
]);

const behavioral = topic("demo-p-people", "behavioral", "Behavioral", 0, "behavioral", [
  [
    "beh-tell-me-about-yourself",
    "Tell me about yourself.",
    "I am a junior full stack developer. I build web apps with React and Node, and I like taking a feature from idea to something real users can click. My latest project was a recipe planner, and now I want to join a team where I can learn from senior engineers.",
    ["Short present, past, future", "Relevant skills", "Why this role"],
  ],
  [
    "beh-difficult-bug",
    "Describe a difficult bug you fixed.",
    "In my recipe planner, saved recipes sometimes disappeared. First I found steps that reproduced it every time. Then I added logs and saw that two requests were overwriting each other. I fixed the order of the updates and added a test so it cannot come back.",
    ["Reproduce first", "Find the root cause", "Prevent a repeat"],
  ],
  [
    "beh-disagreement",
    "Tell me about a time you disagreed with a teammate.",
    "On a team project, a teammate wanted to store everything in one big component state, and I preferred splitting it. We listened to each other, built a small prototype of both, and the split version was easier to test. We went with it, and he helped me finish it.",
    ["Listen first", "Use evidence", "Commit to the decision"],
  ],
  [
    "beh-learning",
    "How do you learn a new technology quickly?",
    "I start with the official docs, then I build something small to try it. When I get stuck, I ask a clear question. Last month I learned Playwright this way, and then I explained it to a friend to check I really understood it.",
    ["Docs first", "Build something small", "Explain it back"],
  ],
]);

const projects = topic("demo-p-people", "projects", "Project stories", 1, "project-story", [
  [
    "proj-overview",
    "Walk me through a project you are proud of.",
    "I built a recipe planner with Next.js and PostgreSQL. People pick recipes for the week and get one shopping list. I did the whole app myself. The hardest decision was how to merge duplicate ingredients, and it now saves about ten minutes of planning for me every week.",
    ["Goal and users", "My role and stack", "Result and lessons"],
  ],
  [
    "proj-hardest-part",
    "What was the hardest technical part of that project?",
    "The hardest part was merging ingredients, like two tablespoons of oil in one recipe and one in another. I could normalize units on the server or in the browser. I chose the server, so there is one tested place for it, and I wrote tests with real recipes.",
    ["One concrete problem", "Options and trade-offs", "How I verified it"],
  ],
  [
    "proj-testing",
    "How did you test it?",
    "I wrote unit tests for the ingredient logic, component tests for the main screens, and a few end to end tests with Playwright for the full flow. When I found a bug, I first wrote a failing test, then fixed it.",
    ["Unit, component, end to end", "Test behavior, not internals", "Failing test first"],
  ],
  [
    "proj-do-differently",
    "What would you do differently next time?",
    "I would design the database tables before writing any screens, because I had to change them twice. I would also add tests from day one, and I would show the app to a friend earlier to get honest feedback.",
    ["Honest reflection", "Specific changes", "Shows growth"],
  ],
]);

/** Generic demo question set: 2 parts, 4 topics, 16 questions. Ids are stable. */
export const demoSet: QuestionSet = {
  id: "demo-set",
  title: "Junior Full Stack Demo",
  visibility: "public",
  editable: false,
  parts: [
    {
      id: "demo-p-technical",
      setId: "demo-set",
      title: "Technical",
      position: 0,
      archived: false,
      topics: [javascript, react],
    },
    {
      id: "demo-p-people",
      setId: "demo-set",
      title: "People and projects",
      position: 1,
      archived: false,
      topics: [behavioral, projects],
    },
  ],
};
