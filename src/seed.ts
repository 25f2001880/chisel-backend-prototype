import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import User from "./models/User";
import Project from "./models/Project";
import Issue from "./models/Issue";

dotenv.config();

const MONGO_URI = process.env.MONGO_PROD_URI;
if (!MONGO_URI) {
  throw new Error("MONGO_PROD_URI is not defined in .env");
}
const ROLES = [
  "Architect",
  "Structural Engineer",
  "Foreman",
  "Electrician",
  "Plumber",
  "Carpenter",
  "Mason",
  "Safety Officer",
  "Laborer",
  "Surveyor",
];

const FLOORPLAN_DATA = {
  walls: [
    { start: [0, 0], end: [12, 0] },
    { start: [12, 0], end: [12, 9] },
    { start: [12, 9], end: [0, 9] },
    { start: [0, 9], end: [0, 0] },
    { start: [5, 0], end: [5, 5] },
    { start: [5, 5], end: [0, 5] },
    { start: [5, 5], end: [12, 5] },
    { start: [8, 5], end: [8, 9] },
  ],
  doors: [
    { position: [2, 0], width: 1.0 },
    { position: [2.5, 5], width: 0.9 },
    { position: [5, 2.5], width: 0.9 },
    { position: [8, 7], width: 0.9 },
    { position: [10, 5], width: 0.9 },
  ],
  windows: [
    { wall: 0, position: 3 },
    { wall: 0, position: 9 },
    { wall: 1, position: 3 },
    { wall: 1, position: 6.5 },
    { wall: 2, position: 3 },
    { wall: 2, position: 10 },
    { wall: 3, position: 7 },
  ],
  rooms: [
    {
      name: "Living Room",
      polygon: [
        [0, 0],
        [5, 0],
        [5, 5],
        [0, 5],
      ],
    },
    {
      name: "Kitchen",
      polygon: [
        [5, 0],
        [12, 0],
        [12, 5],
        [5, 5],
      ],
    },
    {
      name: "Bedroom",
      polygon: [
        [0, 5],
        [8, 5],
        [8, 9],
        [0, 9],
      ],
    },
    {
      name: "Bathroom",
      polygon: [
        [8, 5],
        [12, 5],
        [12, 9],
        [8, 9],
      ],
    },
  ],
};

const STATUSES: ("open" | "in_progress" | "resolved")[] = [
  "open",
  "in_progress",
  "resolved",
];
const PRIORITIES: ("low" | "medium" | "high")[] = ["low", "medium", "high"];

const ISSUE_POSITIONS: { x: number; z: number }[] = [
  { x: 1.5, z: 1.2 },
  { x: 6.8, z: 0.5 },
  { x: 9.2, z: 2.8 },
  { x: 3.0, z: 6.5 },
  { x: 10.5, z: 4.2 },
  { x: 7.0, z: 7.8 },
  { x: 4.5, z: 3.5 },
  { x: 2.0, z: 8.2 },
  { x: 11.0, z: 6.0 },
  { x: 0.8, z: 4.5 },
];

const ISSUE_TEMPLATES = [
  {
    name: "Crack in foundation",
    description:
      "Hairline crack observed in the northeast corner of the foundation slab.",
  },
  {
    name: "Plumbing leak under sink",
    description: "Water pipe beneath the kitchen sink is leaking steadily.",
  },
  {
    name: "Electrical outlet short",
    description: "Living room outlet keeps tripping the breaker when used.",
  },
  {
    name: "Window frame misaligned",
    description: "Bedroom window does not close flush, letting in draft.",
  },
  {
    name: "Drywall damage in hallway",
    description: "Large hole in hallway drywall near the bathroom entrance.",
  },
  {
    name: "Missing roof tiles",
    description: "Several roof tiles came loose after the last storm.",
  },
  {
    name: "Bathroom door handle broken",
    description: "Handle is loose and the latch no longer engages.",
  },
  {
    name: "HVAC not cooling",
    description: "Air conditioning unit is blowing warm air on all settings.",
  },
  {
    name: "Paint peeling on ceiling",
    description: "Living room ceiling paint is bubbling and peeling.",
  },
  {
    name: "Cracked kitchen floor tile",
    description: "Porcelain tile near the island has a visible crack.",
  },
];

const COMMENT_TEXTS = [
  "I'll inspect this first thing tomorrow.",
  "Already ordered the replacement parts.",
  "Sent a crew to take care of it today.",
  "Need to check the blueprints before proceeding.",
  "This is a safety issue — prioritizing it.",
  "Can we bring in a specialist for this?",
  "Scheduled the repair for this week.",
  "Let me review and update the status shortly.",
  "Confirmed — needs immediate attention.",
  "Waiting on material delivery before we can start.",
];

async function seed() {
  await mongoose.connect(MONGO_URI as string);
  console.log("Connected to MongoDB");

  await Promise.all([
    User.deleteMany({}),
    Project.deleteMany({}),
    Issue.deleteMany({}),
  ]);
  console.log("Cleared existing data");

  const PASSWORD = "password123";
  const hashedPassword = await bcrypt.hash(PASSWORD, 10);

  const users = [];
  for (let i = 1; i <= 20; i++) {
    const username = `user${i}`;
    const user = await User.create({
      username,
      password: hashedPassword,
      projects: [],
    });
    users.push(user);
  }
  console.log(`Created ${users.length} users`);

  const credsPath = path.join(__dirname, "..", "seed-credentials.txt");
  const credsContent = users
    .map((u) => `username: ${u.username}, password: ${PASSWORD}`)
    .join("\n");
  fs.writeFileSync(credsPath, credsContent + "\n");
  console.log(`Credentials written to ${credsPath}`);

  const headOfConstruction = users[0];

  const issues = [];
  for (let i = 0; i < ISSUE_TEMPLATES.length; i++) {
    const tmpl = ISSUE_TEMPLATES[i];
    const assignee = users[Math.floor(Math.random() * users.length)];
    const assignTo = users[Math.floor(Math.random() * users.length)];
    const numComments = 2 + Math.floor(Math.random() * 4);
    const comments = [];
    for (let j = 0; j < numComments; j++) {
      const author = users[Math.floor(Math.random() * users.length)];
      const createdAt = new Date(
        Date.now() - Math.random() * 14 * 24 * 60 * 60 * 1000,
      );
      comments.push({
        author: author._id,
        content:
          COMMENT_TEXTS[Math.floor(Math.random() * COMMENT_TEXTS.length)],
        createdAt,
      });
    }

    const issue = await Issue.create({
      name: tmpl.name,
      description: tmpl.description,
      status: STATUSES[i % STATUSES.length],
      priority: PRIORITIES[i % PRIORITIES.length],
      openedBy: assignee._id,
      assignedTo: assignTo._id,
      position: ISSUE_POSITIONS[i],
      comments,
    });
    issues.push(issue);
  }
  console.log(`Created ${issues.length} issues with comments`);

  const project = await Project.create({
    projectName: "Chisel HQ — Demo Project",
    headOfConstruction: headOfConstruction._id,
    workers: users.slice(1).map((u) => ({
      worker: u._id,
      role: ROLES[Math.floor(Math.random() * ROLES.length)],
    })),
    issues: issues.map((i) => i._id),
    map_3d: FLOORPLAN_DATA,
  });

  await User.updateMany(
    { _id: { $in: users.map((u) => u._id) } },
    { $push: { projects: project._id } },
  );

  console.log(`Created project: "${project.projectName}"`);
  console.log(`Head of Construction: ${headOfConstruction.username}`);
  console.log("Seed complete!");
  console.log(`All users have password: ${PASSWORD}`);

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
