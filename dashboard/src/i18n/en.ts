import type ar from "./ar";

const en: typeof ar = {
  app: { name: "Souq Mobile", sub: "Dashboard" },
  common: {
    network: "Can't reach the server. Make sure the backend is running.",
    retry: "Try again", cancel: "Cancel", save: "Save", send: "Send", back: "Back", close: "Close",
    loading: "Loading…", empty: "Nothing here", error: "Something went wrong", lang: "العربية", none: "—",
    signOut: "Sign out", today: "Today", yesterday: "Yesterday", copy: "Copy", copied: "Copied",
  },
  nav: { home: "Home", merchants: "Merchants", support: "Support inbox", soon: "Soon" },
  roles: { super_admin: "Super admin", admin: "Admin" },
  perms: { merchant_reviews: "Merchant reviews & support", prices: "Catalog & prices", announcements: "News" },
  login: {
    title: "Sign in to the dashboard", sub: "Admins only. We'll send a code to your number.",
    mobile: "Mobile number", mobilePh: "01xxxxxxxxx", invalid: "Enter a valid 11-digit Egyptian number",
    send: "Send code", code: "Code", codeSub: "We sent a code to {{m}}", verify: "Sign in", change: "Change number",
    resend: "Resend code", resendIn: "You can resend in {{s}}s",
    notAdmin: "This number isn't an admin account. Ask the super admin for access.",
  },
  home: {
    hello: "Hello {{name}}", sub: "Here's what's waiting today",
    pending: "Requests awaiting review", approved: "Verified merchants", suspended: "Suspended accounts", threads: "Support threads",
    waitingReply: "awaiting reply", review: "Review requests", openInbox: "Open inbox", latest: "Latest requests",
    noPending: "No requests waiting, all clear",
  },
  status: { under_review: "Under review", approved: "Verified", rejected: "Rejected", suspended: "Suspended", all: "All" },
  merchants: {
    title: "Merchants", sub: "Review sign-ups and verify merchants",
    search: "Search by name, number or area", name: "Merchant", mobile: "Mobile", place: "Area", doc: "Document",
    status: "Status", joined: "Joined", shop: "Shop", noShop: "No shop", registry: "Registry", nationalId: "National ID",
    missingDoc: "No photo", open: "Open", total: "{{n}} merchants",
  },
  merchant: {
    shopName: "Shop name", shopNameEn: "English name", contact: "Account holder", mobile: "Mobile", governorate: "Governorate",
    area: "Area", address: "Address", registryNo: "Commercial registry no.", taxNo: "Tax card no.", account: "Account",
    joined: "Signed up", reviewed: "Last review", reason: "Reason", documents: "Documents", registryPhoto: "Registry photo",
    idPhoto: "National ID photo", logo: "Logo", shopPhotos: "Shop photos", noPhoto: "The merchant hasn't uploaded this",
    photoFailed: "The photo won't open", openFull: "Open full size",
    approve: "Verify merchant", reject: "Reject", suspend: "Suspend", reinstate: "Reinstate",
    rejectTitle: "Reject request", suspendTitle: "Suspend account", reasonLabel: "Reason (shown to the merchant)",
    reasonPh: "e.g. The registry photo is blurry, please upload it again", reasonReq: "Write a reason so the merchant knows what to fix",
    approveConfirm: "Verify {{name}}? They can join the market and chat with merchants straight away.",
    reinstateConfirm: "Reinstate {{name}}?",
    done: { approved: "Verified", rejected: "Rejected", suspended: "Suspended", reinstated: "Reinstated" },
    incomplete: "Can't verify yet: {{what}}",
    checklist: "Before verifying, check that the name and registry number match the photo.", checklistId: "Before verifying, check that the name matches the ID photo.",
  },
  support: {
    title: "Support inbox", sub: "Answer merchants' questions", search: "Search by name or number", pick: "Pick a conversation",
    you: "You", merchantSaid: "Merchant", replyPh: "Write your reply…", replied: "Sent", messages: "{{n}} messages",
    awaiting: "Awaiting reply", answered: "Answered", empty: "No support messages yet",
  },
  denied: { title: "Not in your permissions", body: "This page needs the “{{perm}}” permission. Ask the super admin if you need it." },
  notFound: "This page doesn't exist",
};
export default en;
