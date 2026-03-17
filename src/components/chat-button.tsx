"use client";

import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ChatButton({ onClick }: { onClick: () => void }) {
  return (
    <Button
      onClick={onClick}
      size="icon-lg"
      className="fixed bottom-4 right-4 z-50 size-12 rounded-full shadow-lg"
    >
      <MessageCircle className="size-5" />
    </Button>
  );
}
