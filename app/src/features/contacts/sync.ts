import { Contact, ContactField, getPermissionsAsync, requestPermissionsAsync } from "expo-contacts";
import { Platform } from "react-native";

import { contacts } from "../../api/endpoints";
import { hashMobile } from "./hash";
import { ContactEntry, replaceContactMap } from "./store";

export type SyncState =
  | { kind: "unsupported" }
  | { kind: "ask" }
  | { kind: "denied" }
  | { kind: "syncing" }
  | { kind: "ready"; contacts: ContactEntry[] }
  | { kind: "error"; message: string };

/** Contacts are a native capability: the web build has nothing to read, so it says so. */
export const contactsSupported = Platform.OS !== "web";

export async function permissionGranted(): Promise<boolean> {
  const { status } = await getPermissionsAsync();
  return status === "granted";
}

/**
 * Reads the address book, hashes each number, asks the server which of them are merchants,
 * and keeps only the names this phone saved. The numbers themselves never leave the device
 * and the server's answer is a list of ids.
 */
export async function syncContacts(): Promise<ContactEntry[]> {
  const { status } = await requestPermissionsAsync();
  if (status !== "granted") throw Object.assign(new Error("denied"), { code: "denied" });

  const rows = await Contact.getAllDetails([ContactField.FULL_NAME, ContactField.PHONES], { limit: 5000 });

  // One hash can belong to several contacts (a shop and a person), so the first name wins.
  const nameByHash = new Map<string, string>();
  for (const row of rows) {
    const name = (row.fullName ?? "").trim();
    if (!name) continue;
    for (const phone of row.phones ?? []) {
      const hash = await hashMobile(phone.number ?? "");
      if (hash && !nameByHash.has(hash)) nameByHash.set(hash, name);
    }
  }
  if (!nameByHash.size) {
    await replaceContactMap([]);
    return [];
  }

  const answer = await contacts.match([...nameByHash.keys()]);
  const entries: ContactEntry[] = answer.contacts.map((match) => ({
    userId: match.userId,
    name: nameByHash.get(match.hash) ?? match.shopName ?? "",
    shopName: match.shopName,
  })).filter((entry) => entry.name);
  await replaceContactMap(entries);
  return entries;
}
