import type { Strings } from "./ar";

const en: Strings = {
  common: {
    back: "Back", retry: "Try again", errorTitle: "Something went wrong", empty: "Nothing here yet",
    network: "Can't reach the server. Check the internet and that the backend is running on the laptop.",
    currency: "EGP", soon: "This part comes in the next phase", today: "Today", yesterday: "Yesterday", optional: "Optional",
  },
  tabs: { prices: "Prices", market: "Market", messages: "Messages", news: "News", account: "Account" },
  splash: { tagline: "Merchant prices and market in one place" },
  login: {
    title: "Welcome to Souq Mobile", sub: "Sign in with your mobile number. We'll text you a code.",
    mobile: "Mobile number", mobilePh: "01X XXXX XXXX", send: "Send code",
    terms: "By signing in you accept the market rules.", invalid: "Enter a valid Egyptian mobile (11 digits starting with 01).",
    cooldown: "Wait a moment before asking for another code.",
  },
  otp: {
    title: "Enter the code", sub: "We sent a 6-digit code to", change: "Change number", verify: "Confirm",
    resendIn: "Resend code in {{s}}s", resend: "Resend code", wrong: "That code isn't right.",
    expired: "This code expired. Ask for a new one.", tooMany: "Too many wrong tries. Ask for a new code.",
    demo: "Demo build: the code is in the backend log (usually 123456).",
  },
  register: {
    last: "Last step", title: "Shop details", titleNoShop: "Your details", sub: "So we can verify your account and give you the verified badge",
    hasShop: "I have a shop", noShop: "No shop",
    shopName: "Shop name", displayName: "Name merchants will see", owner: "Owner name", fullName: "Full name",
    governorate: "Governorate", area: "Area", registryNo: "Commercial registry no.", taxNo: "Tax card no.",
    registryPhoto: "Commercial registry photo", idPhoto: "National ID photo", logo: "Shop logo or photo",
    upload: "Upload photo", uploaded: "uploaded", change: "Change", pick: "Choose from photos", camera: "Take photo",
    note: "Merchants only see your shop name and area. The rest is for review.",
    noteNoShop: "Merchants only see the name you chose and your area. Your ID is for review only and is never shown.",
    send: "Send for review", required: "Required", needPhoto: "Upload the photo first",
  },
  review: {
    title: "We're reviewing your details", sub: "Reviews usually take one working day. We'll text you as soon as your account is active.",
    step1: "Phone number confirmed", step2: "Details received", step3: "Reviewing your registry", step3Id: "Reviewing your ID", step4: "Account active, join the market",
    sent: "What you sent", edit: "Edit", meanwhile: "Meanwhile, you can browse today's prices.", cta: "See today's prices",
    help: "Questions? Contact us", registry: "Commercial registry", nationalId: "National ID", noDoc: "No photo uploaded yet",
    rejected: "Your application was rejected", suspended: "Your account is suspended", reason: "Reason", check: "Check status now",
  },
  prices: {
    title: "Today's prices", updated: "Updated {{t}}", search: "Search a phone, e.g. A55",
    changed: "Changed", up: "Up", down: "Down", all: "All", models: "models", from: "from", noPrice: "No price yet",
  },
  phone: {
    title: "Phone details", lowest: "Lowest price today", range: "{{lo}} to {{hi}}", distributors: "{{n}} distributors",
    storage: "Storage", colour: "Colour", specs: "Specs", compare: "Compare", follow: "Follow price", following: "Following",
    market: "Market offers", screen: "Screen", chipset: "Chipset", ram: "RAM", battery: "Battery", camera: "Camera",
    os: "OS", network: "Network", release: "Released", storageOptions: "Storage options",
  },
  compare: { title: "Compare", onlyDiff: "Differences only", change: "Change", add: "Add a phone", pick: "Pick a phone to compare" },
  search: {
    ph: "Search by model or brand", results: "{{n}} results", none: "No phone with that name",
    missTitle: "Can't find the phone you want?", missSub: "Ask for it in the market and merchants will reply", missCta: "Ask in the market",
    hint: "Type a model or brand, in Arabic or English",
  },
  changes: { title: "Changed today", sub: "{{n}} prices since this morning", biggest: "Biggest moves first", was: "Was {{p}} · {{t}}", none: "No price moved today yet" },
  notifications: { title: "Notifications", markAll: "Mark all read", all: "All", prices: "Prices", messages: "Messages", offers: "Offers", news: "News", none: "No notifications" },
  account: { title: "Account", shop: "Shop details", logout: "Sign out", language: "Language", arabic: "عربي", english: "English", status: "Account status" },
  status: { under_review: "Under review", approved: "Verified", rejected: "Rejected", suspended: "Suspended" },
};
export default en;
