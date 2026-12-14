"use client";
import { useEffect, useState } from "react";
import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { sendOperatorInvitationMessage } from "@/lib/booking-actions";
import { PendingForm, PendingSubmitButton } from "@/components/pending-actions";

type InvitationMessage = {
  id: string;
  senderId?: string;
  body?: string;
};

export function OperatorInvitationMessageThread({ invitationId }: { invitationId: string }) {
  const [messages, setMessages] = useState<InvitationMessage[]>([]);
  const [body, setBody] = useState("");
  const [status, setStatus] = useState("");

  useEffect(
    () =>
      onSnapshot(
        query(
          collection(getFirebaseFirestore(), "operatorInvitations", invitationId, "messages"),
          orderBy("createdAt", "asc"),
        ),
        (snapshot) =>
          setMessages(
            snapshot.docs.map((item) => ({
              id: item.id,
              ...(item.data() as Omit<InvitationMessage, "id">),
            })),
          ),
        () => setStatus("Unable to load this invitation conversation."),
      ),
    [invitationId],
  );

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = body.trim();
    if (!message) return;
    setStatus("Sending…");
    try {
      await sendOperatorInvitationMessage(invitationId, message);
      setBody("");
      setStatus("");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Message could not be sent.");
    }
  }

  return (
    <section className="mt-4 rounded-lg border border-[#dce6dc]">
      <h3 className="border-b border-[#edf1ed] p-3 text-xs font-extrabold">
        Invitation conversation
      </h3>
      <div className="max-h-64 space-y-2 overflow-y-auto bg-[#f8faf7] p-3">
        {messages.length ? (
          messages.map((message) => (
            <p
              key={message.id}
              className={`max-w-[85%] rounded-lg p-3 text-xs leading-5 ${
                message.senderId === getFirebaseAuth().currentUser?.uid
                  ? "ml-auto bg-[#e6f3e7]"
                  : "bg-white"
              }`}
            >
              {message.body}
            </p>
          ))
        ) : (
          <p className="text-xs text-[#718078]">No messages yet.</p>
        )}
      </div>
      <PendingForm onSubmit={submit} className="flex gap-2 border-t border-[#edf1ed] p-3">
        <input
          value={body}
          onChange={(event) => setBody(event.target.value)}
          className="min-w-0 flex-1 rounded-lg border border-[#dce6dc] px-3 py-2 text-xs"
          placeholder="Message the equipment owner…"
          aria-label="Invitation message"
        />
        <PendingSubmitButton
          pendingLabel="Sending message…"
          disabled={!body.trim()}
          className="rounded-lg bg-[#2d8242] px-3 text-xs font-bold text-white disabled:opacity-50"
        >
          Send
        </PendingSubmitButton>
      </PendingForm>
      {status && (
        <p role="status" className="px-3 pb-3 text-xs text-[#718078]">
          {status}
        </p>
      )}
    </section>
  );
}
