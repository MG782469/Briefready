/**
 * Schema website-1.0 (plan 9.4 / 9.6). Weights and critical groups are fixed
 * before the build: 17 base decisions, total weight 36, 8 critical groups.
 */

export type ValueType = "set" | "single" | "flag";

export interface DecisionDef {
  key: string;
  label: string;
  weight: number;
  valueType: ValueType;
  group?: CriticalGroup;
  module?: ModuleKey;
  /** Question template (plan A.3). */
  question: string;
  options: string[];
  answerEffort: 1 | 1.5 | 2;
  /** Decisions this one can close when answered (dependency graph, plan 7.2 E). */
  dependents?: string[];
}

export type CriticalGroup =
  | "Goal"
  | "Pages"
  | "Features"
  | "Deadline"
  | "Budget"
  | "Content ownership"
  | "Definition of done"
  | "Transactions";

export const CRITICAL_GROUPS: CriticalGroup[] = [
  "Goal",
  "Pages",
  "Features",
  "Deadline",
  "Budget",
  "Content ownership",
  "Definition of done",
  "Transactions",
];

export type ModuleKey = "ordering" | "payment" | "booking" | "blog" | "multilingual";

export const MODULE_LABEL: Record<ModuleKey, string> = {
  ordering: "online ordering",
  payment: "online payment",
  booking: "online booking",
  blog: "a blog",
  multilingual: "more than one language",
};

export const BASE_DECISIONS: DecisionDef[] = [
  {
    key: "goal",
    label: "Goal of the website",
    weight: 3,
    valueType: "single",
    group: "Goal",
    question: "What is the main thing the website should do for your business?",
    options: ["Show information", "Get enquiries / calls", "Sell or take orders", "Take bookings"],
    answerEffort: 1,
  },
  {
    key: "pages.list",
    label: "Pages",
    weight: 3,
    valueType: "set",
    group: "Pages",
    question: "Which pages do you need?",
    options: ["Home", "About", "Services / Menu", "Gallery", "Contact", "Other"],
    answerEffort: 1,
  },
  {
    key: "features",
    label: "Features",
    weight: 3,
    valueType: "set",
    group: "Features",
    question: "Which features are must-haves?",
    options: ["Contact form", "WhatsApp button", "Map", "Reviews", "Login", "Other"],
    answerEffort: 1.5,
  },
  {
    key: "deadline",
    label: "Deadline",
    weight: 3,
    valueType: "single",
    group: "Deadline",
    question: "What date must it be live, and is that date fixed?",
    options: ["Within a week", "2-4 weeks", "Specific date: __", "Flexible"],
    answerEffort: 1,
  },
  {
    key: "budget",
    label: "Budget",
    weight: 3,
    valueType: "single",
    group: "Budget",
    question: "What budget range works for you?",
    options: ["Under ₹5k", "₹5k-15k", "₹15k-40k", "₹40k+"],
    answerEffort: 1,
  },
  {
    key: "content.text.owner",
    label: "Who writes the text",
    weight: 1,
    valueType: "single",
    group: "Content ownership",
    question: "Who will provide the text?",
    options: ["You", "Me (extra cost)", "Mix"],
    answerEffort: 1,
  },
  {
    key: "content.images.owner",
    label: "Who provides images",
    weight: 1,
    valueType: "single",
    group: "Content ownership",
    question: "Who will provide the photos / images?",
    options: ["You", "Me (stock / shoot, extra)", "Mix"],
    answerEffort: 1,
  },
  {
    key: "content.logo.owner",
    label: "Who provides the logo",
    weight: 1,
    valueType: "single",
    group: "Content ownership",
    question: "Do you already have a logo, or should I design one?",
    options: ["I have one", "Design one (extra)"],
    answerEffort: 1,
  },
  {
    key: "definition_of_done",
    label: "Definition of done",
    weight: 3,
    valueType: "single",
    group: "Definition of done",
    question: "When do we call the project finished?",
    options: ["After your final approval", "After N revision rounds", "When it is live"],
    answerEffort: 1,
  },
  {
    key: "transactions",
    label: "Online transactions (order / pay / book)",
    weight: 3,
    valueType: "set",
    group: "Transactions",
    question: "Is the site only to show information, or should customers order, pay or book online? (pick all that apply)",
    options: ["Info only", "Online ordering", "Online payment", "Bookings", "Not sure"],
    answerEffort: 1,
    dependents: [
      "ordering.catalogue",
      "ordering.delivery",
      "ordering.notifications",
      "ordering.invoices",
      "payment.provider",
      "payment.refunds",
      "booking.calendar",
      "booking.cancellation",
      "booking.reminders",
      "booking.resources",
    ],
  },
  {
    key: "design.style",
    label: "Design style",
    weight: 2,
    valueType: "single",
    question: "Please share 2-3 websites or Instagram pages whose look you like.",
    options: [],
    answerEffort: 2,
  },
  {
    key: "audience",
    label: "Target audience",
    weight: 2,
    valueType: "single",
    question: "Who are the main visitors? (local customers, tourists, businesses...)",
    options: ["Local customers", "Businesses", "Students", "Other"],
    answerEffort: 1.5,
  },
  {
    key: "revisions",
    label: "Revision rounds",
    weight: 2,
    valueType: "single",
    question: "How many rounds of changes should the price include?",
    options: ["1", "2", "3"],
    answerEffort: 1,
  },
  {
    key: "domain_hosting",
    label: "Domain & hosting",
    weight: 2,
    valueType: "single",
    question: "Do you already have a domain and hosting, or should I buy them for you?",
    options: ["I have them", "Buy for me", "Not sure"],
    answerEffort: 1,
  },
  {
    key: "platform",
    label: "Platform / technology",
    weight: 2,
    valueType: "single",
    question: "Any preference for the platform (WordPress, Shopify, custom code), or should I choose?",
    options: ["You choose", "WordPress", "Shopify", "Custom"],
    answerEffort: 1,
  },
  {
    key: "languages",
    label: "Languages",
    weight: 1,
    valueType: "set",
    question: "Which languages should the site be in?",
    options: ["English", "Hindi", "Both", "Other"],
    answerEffort: 1,
  },
  {
    key: "maintenance",
    label: "Maintenance after launch",
    weight: 1,
    valueType: "single",
    question: "After launch, who updates the site — you, or should I offer a maintenance plan?",
    options: ["I will update", "Maintenance plan"],
    answerEffort: 1,
  },
];

export const MODULE_DECISIONS: DecisionDef[] = [
  // e-commerce: ordering
  { key: "ordering.catalogue", label: "Product catalogue size", weight: 2, valueType: "single", module: "ordering", question: "Roughly how many products / menu items will be sold online?", options: ["Under 20", "20-100", "100+"], answerEffort: 1 },
  { key: "ordering.delivery", label: "Delivery or pickup", weight: 2, valueType: "single", module: "ordering", group: "Transactions", question: "Will orders be delivered, picked up, or both?", options: ["Delivery", "Pickup", "Both"], answerEffort: 1 },
  { key: "ordering.notifications", label: "Order notifications", weight: 1, valueType: "single", module: "ordering", question: "How should you be told about new orders?", options: ["WhatsApp", "Email", "SMS"], answerEffort: 1 },
  { key: "ordering.invoices", label: "GST invoices", weight: 1, valueType: "single", module: "ordering", question: "Do customers need GST invoices?", options: ["Yes", "No"], answerEffort: 1 },
  // e-commerce: online payment
  { key: "payment.provider", label: "Payment provider account", weight: 2, valueType: "single", module: "payment", group: "Transactions", question: "Do you have a payment gateway account (Razorpay, PhonePe, Stripe...), or should I set one up?", options: ["I have one", "Set it up"], answerEffort: 1 },
  { key: "payment.refunds", label: "Online refunds", weight: 1, valueType: "single", module: "payment", question: "Should refunds be handled online?", options: ["Yes", "No, manually"], answerEffort: 1 },
  // booking
  { key: "booking.calendar", label: "Calendar source", weight: 2, valueType: "single", module: "booking", question: "Where do you keep your schedule today (Google Calendar, register, app)?", options: ["Google Calendar", "Paper / register", "Other app"], answerEffort: 1 },
  { key: "booking.cancellation", label: "Cancellation rules", weight: 2, valueType: "single", module: "booking", group: "Transactions", question: "Can customers cancel or reschedule online, and until when?", options: ["Yes, up to 24h before", "No online cancellation"], answerEffort: 1 },
  { key: "booking.reminders", label: "Booking reminders", weight: 1, valueType: "single", module: "booking", question: "Should customers get reminders before a booking?", options: ["WhatsApp", "Email", "None"], answerEffort: 1 },
  { key: "booking.resources", label: "Staff / rooms to book", weight: 1, valueType: "single", module: "booking", question: "Are bookings for specific staff, rooms or classes?", options: ["Staff", "Rooms", "Classes", "Just time slots"], answerEffort: 1.5 },
  // blog
  { key: "blog.writer", label: "Who writes blog posts", weight: 1, valueType: "single", module: "blog", question: "Who will write the blog posts?", options: ["You", "Me (extra)"], answerEffort: 1 },
  { key: "blog.frequency", label: "Posting frequency", weight: 1, valueType: "single", module: "blog", question: "How often will new posts go up?", options: ["Weekly", "Monthly", "Rarely"], answerEffort: 1 },
  { key: "blog.categories", label: "Blog categories", weight: 1, valueType: "single", module: "blog", question: "What topics / categories will the blog have?", options: [], answerEffort: 2 },
  { key: "blog.cms_training", label: "CMS training", weight: 1, valueType: "single", module: "blog", question: "Do you want a short training to post on your own?", options: ["Yes", "No"], answerEffort: 1 },
  // multilingual
  { key: "multilingual.translator", label: "Who translates", weight: 1, valueType: "single", module: "multilingual", question: "Who will translate the content into the other language(s)?", options: ["You", "Me (extra)"], answerEffort: 1 },
  { key: "multilingual.switcher", label: "Language switcher", weight: 1, valueType: "single", module: "multilingual", question: "Should visitors be able to switch languages on every page?", options: ["Yes", "No"], answerEffort: 1 },
];

/** Keys that are recorded as context only and never scored. */
export const META_KEYS = ["project.type", "business"] as const;
/** pages.count is a component of the pages.list decision. */
export const COMPONENT_OF: Record<string, string> = { "pages.count": "pages.list" };

export const ALL_DECISIONS: DecisionDef[] = [...BASE_DECISIONS, ...MODULE_DECISIONS];
export const DECISION_BY_KEY: Record<string, DecisionDef> = Object.fromEntries(
  ALL_DECISIONS.map((d) => [d.key, d]),
);

export const ALLOWED_KEYS = new Set<string>([
  ...ALL_DECISIONS.map((d) => d.key),
  ...META_KEYS,
  ...Object.keys(COMPONENT_OF),
]);

export function decisionOf(key: string): string {
  return COMPONENT_OF[key] ?? key;
}

export const TOTAL_BASE_WEIGHT = BASE_DECISIONS.reduce((s, d) => s + d.weight, 0); // 36
