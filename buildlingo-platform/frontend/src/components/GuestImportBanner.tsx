import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ApiError, api } from "../api/client";
import { readText, writeText } from "../lib/storage";
import { clearGuestState, guestImport } from "../state/guest";
import { useSession } from "../state/session";
import { useToast } from "../state/toast";

/** Asks before merging, because a shared computer may hold someone else's progress. */
export function GuestImportBanner() {
  const { user } = useSession();
  return user?.role === "student" ? <Offer key={user.id} userId={user.id} /> : null;
}

function Offer({ userId }: { userId: number }) {
  const declinedKey = `bl.import.declined.${userId}`;
  const toast = useToast();
  const client = useQueryClient();
  const [{ count, body }] = useState(guestImport);
  const [done, setDone] = useState(() => count === 0 || readText(declinedKey) === String(count));
  const [busy, setBusy] = useState(false);
  if (done) return null;

  const accept = async () => {
    setBusy(true);
    try {
      await api("progress/import/", { method: "POST", body });
      clearGuestState();
      await client.invalidateQueries({ queryKey: ["learner-state"] });
      setDone(true);
      toast("Progress added to your account.");
    } catch (error) {
      toast(error instanceof ApiError ? error.message : "Couldn’t add that progress. Try again.");
      setBusy(false);
    }
  };
  const decline = () => {
    writeText(declinedKey, String(count));
    setDone(true);
  };
  return (
    <section className="panel banner" aria-label="Progress in this browser">
      <p>This browser has {count} saved or missed {count === 1 ? "term" : "terms"} from before you signed in. Add {count === 1 ? "it" : "them"} to your account?</p>
      <div className="row">
        <button type="button" className="primary" disabled={busy} onClick={accept}>Add to my account</button>
        <button type="button" disabled={busy} onClick={decline}>Not mine</button>
      </div>
    </section>
  );
}
