import { Contact, ContactField, getPermissionsAsync, requestPermissionsAsync } from "expo-contacts";
import { Linking, Platform } from "react-native";

import { contacts } from "../../api/endpoints";
import { hashMobile } from "./hash";
import { ContactEntry, replaceContactMap } from "./store";

/** The server takes this many numbers in one question. */
const PER_REQUEST = 5000;
const HASH_AT_ONCE = 200;

/** Contacts are a native capability: the web build has nothing to read, so it says so. */
export const contactsSupported = Platform.OS !== "web";

export async function permissionGranted(): Promise<boolean> {
  const { status } = await getPermissionsAsync();
  return status === "granted";
}

/**
 * The system's own question, or its settings page once Android stops showing the question.
 * Says whether contacts may be read now.
 */
export async function askPermission(): Promise<boolean> {
  const answer = await requestPermissionsAsync();
  if (answer.status === "granted") return true;
  if (!answer.canAskAgain) await Linking.openSettings().catch(() => undefined);
  return false;
}

/**
 * Reads the address book, hashes each number, asks the server which of them are merchants,
 * and keeps only the names this phone saved. The numbers themselves never leave the device
 * and the server's answer is a list of ids.
 */
export async function syncContacts(): Promise<ContactEntry[]> {
  const rows = await Contact.getAllDetails([ContactField.FULL_NAME, ContactField.PHONES]);

  const saved = rows.flatMap((row) => {
    const name = (row.fullName ?? "").trim();
    return name ? (row.phones ?? []).map((phone) => ({ name, number: phone.number ?? "" })) : [];
  });

  // One number can be saved under several contacts (a shop and a person), so the first name wins.
  const nameByHash = new Map<string, string>();
  for (let i = 0; i < saved.length; i += HASH_AT_ONCE) {
    const part = saved.slice(i, i + HASH_AT_ONCE);
    const hashes = await Promise.all(part.map((entry) => hashMobile(entry.number)));
    hashes.forEach((hash, n) => { if (hash && !nameByHash.has(hash)) nameByHash.set(hash, part[n].name); });
  }

  const hashes = [...nameByHash.keys()];
  const matches: Awaited<ReturnType<typeof contacts.match>>["contacts"] = [];
  for (let i = 0; i < hashes.length; i += PER_REQUEST) {
    matches.push(...(await contacts.match(hashes.slice(i, i + PER_REQUEST))).contacts);
  }
  const entries: ContactEntry[] = matches.map((match) => ({
    userId: match.userId,
    name: nameByHash.get(match.hash) ?? match.shopName ?? "",
    shopName: match.shopName,
  })).filter((entry) => entry.name).sort((a, b) => a.name.localeCompare(b.name));
  await replaceContactMap(entries);
  return entries;
}
