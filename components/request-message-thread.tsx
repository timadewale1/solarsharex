"use client";
import { useEffect, useState } from "react";
import { collection, onSnapshot, query } from "firebase/firestore";
import { getFirebaseFirestore } from "@/lib/firebase/client";
import { sendRequestMessage } from "@/lib/booking-actions";
import { PendingForm, PendingSubmitButton } from "@/components/pending-actions";
export function RequestMessageThread({ requestId }: { requestId: string }) {
  const [messages, setMessages] = useState<any[]>([]);
  const [body, setBody] = useState("");
  const [state, setState] = useState("");
  useEffect(
    () =>
      onSnapshot(
        query(collection(getFirebaseFirestore(), "serviceRequests", requestId, "messages")),
        (s) => setMessages(s.docs.map((d) => ({ id: d.id, ...d.data() }) as any)),
        () => setState("Unable to load messages."),
      ),
    [requestId],
  );
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setState("Sending…");
    try {
      await sendRequestMessage(requestId, body.trim());
      setBody("");
      setState("");
    } catch {
      setState("Message could not be sent.");
    }
  }
  return (
    <section className="rounded-xl border border-[#dce6dc] bg-white">
      <div className="border-b border-[#edf1ed] p-5">
        <h3 className="font-extrabold">Request conversation</h3>
        <p className="mt-1 text-xs text-[#718078]">Messages stay attached to this request.</p>
      </div>
      <div className="max-h-80 space-y-3 overflow-y-auto bg-[#f8faf7] p-5">
        {messages.length ? (
          messages.map((m) => (
            <div key={m.id} className="max-w-[85%] rounded-lg bg-white p-3 text-xs leading-5">
              {m.body}
            </div>
          ))
        ) : (
          <p className="text-xs text-[#718078]">No messages yet.</p>
        )}
      </div>
      <PendingForm onSubmit={submit} className="flex gap-2 border-t border-[#edf1ed] p-4">
        <input
          value={body}
          onChange={(event) => setBody(event.target.value)}
          className="min-w-0 flex-1 rounded-lg border border-[#dce6dc] px-3 py-3 text-xs"
          placeholder="Write a message…"
          aria-label="Message"
        />
        <PendingSubmitButton
          pendingLabel="Sending message…"
          disabled={!body.trim()}
          className="rounded-lg bg-[#2d8242] px-4 text-xs font-bold text-white disabled:cursor-not-allowed disabled:bg-[#8aa18c]"
        >
          Send
        </PendingSubmitButton>
      </PendingForm>
      {state && (
        <p role="status" className="px-4 pb-4 text-xs text-[#8f641a]">
          {state}
        </p>
      )}
    </section>
  );
}
