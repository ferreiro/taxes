"use client";

import { useState } from "react";
import { ChatButton } from "./chat-button";
import { ChatPanel } from "./chat-panel";

export function ChatProvider() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      {!isOpen && <ChatButton onClick={() => setIsOpen(true)} />}
      {isOpen && <ChatPanel onClose={() => setIsOpen(false)} />}
    </>
  );
}
