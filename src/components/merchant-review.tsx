"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";

interface MerchantRule {
  id: number;
  merchantDomain: string;
  merchantName: string | null;
  categoryId: number | null;
  approved: boolean;
  websiteDescription: string | null;
}

interface Category {
  id: number;
  name: string;
  type: string;
  color: string;
}

interface MerchantReviewProps {
  rules: MerchantRule[];
  categories: Category[];
  onApprove: (ruleId: number, categoryId: number) => void;
  onApproveAll: () => void;
}

function Sparkles({ x, y }: { x: number; y: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const colors = ["#10b981", "#34d399", "#fbbf24", "#818cf8", "#c084fc"];
    const particles = Array.from({ length: 18 }, () => {
      const angle = Math.random() * Math.PI * 2;
      const speed = 4 + Math.random() * 8;
      return {
        x: 200, y: 100,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 2 + Math.random() * 3,
        color: colors[Math.floor(Math.random() * colors.length)],
        life: 1,
      };
    });

    let animId: number;
    const animate = () => {
      ctx.clearRect(0, 0, 400, 200);
      let alive = false;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.92;
        p.vy *= 0.92;
        p.life -= 0.04;
        if (p.life <= 0) continue;
        alive = true;
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
        ctx.fill();
      }
      if (alive) animId = requestAnimationFrame(animate);
    };
    animate();
    return () => cancelAnimationFrame(animId);
  }, [x, y]);

  return (
    <canvas
      ref={canvasRef}
      width={400}
      height={200}
      className="pointer-events-none fixed z-[9999]"
      style={{ left: x - 200, top: y - 100 }}
    />
  );
}

export function MerchantReview({
  rules,
  categories,
  onApprove,
  onApproveAll,
}: MerchantReviewProps) {
  const [localCategoryMap, setLocalCategoryMap] = useState<
    Record<number, number>
  >({});
  const [sparkle, setSparkle] = useState<{ id: number; x: number; y: number } | null>(null);
  const sparkleCounter = useRef(0);

  const handleApprove = useCallback((ruleId: number, catId: number, e: React.MouseEvent) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setSparkle({ id: ++sparkleCounter.current, x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
    onApprove(ruleId, catId);
    setTimeout(() => setSparkle(null), 800);
  }, [onApprove]);

  const pendingRules = rules.filter((r) => !r.approved);
  const approvedRules = rules.filter((r) => r.approved);

  return (
    <div className="space-y-6">
      {sparkle && <Sparkles key={sparkle.id} x={sparkle.x} y={sparkle.y} />}

      {pendingRules.length > 0 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-lg">
              Review Merchant Categories ({pendingRules.length} pending)
            </CardTitle>
            <Button onClick={onApproveAll} size="sm">
              Approve All
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {pendingRules.map((rule) => {
              const selectedCat =
                localCategoryMap[rule.id] || rule.categoryId;
              return (
                <div
                  key={rule.id}
                  className="flex items-center gap-4 py-2 border-b last:border-0"
                >
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">
                      {rule.merchantDomain}
                    </p>
                    {rule.websiteDescription && (
                      <p className="text-xs text-muted-foreground truncate">
                        {rule.websiteDescription}
                      </p>
                    )}
                  </div>

                  <Select
                    value={selectedCat?.toString() || ""}
                    onValueChange={(v) => {
                      if (v) setLocalCategoryMap((prev) => ({
                        ...prev,
                        [rule.id]: parseInt(v),
                      }));
                    }}
                  >
                    <SelectTrigger className="w-[200px]">
                      {(() => {
                        const cat = categories.find((c) => c.id === selectedCat);
                        return cat ? (
                          <span className="flex flex-1 items-center gap-2 text-left truncate">
                            <span
                              className="h-2 w-2 rounded-full shrink-0"
                              style={{ backgroundColor: cat.color }}
                            />
                            {cat.name}
                            <span className="text-xs text-muted-foreground">({cat.type})</span>
                          </span>
                        ) : (
                          <span className="flex flex-1 text-left text-muted-foreground">Select category</span>
                        );
                      })()}
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((c) => (
                        <SelectItem key={c.id} value={c.id.toString()}>
                          <div className="flex items-center gap-2">
                            <div
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: c.color }}
                            />
                            {c.name}
                            <span className="text-xs text-muted-foreground">({c.type})</span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Button
                    size="sm"
                    onClick={(e) => {
                      const catId = selectedCat;
                      if (catId) handleApprove(rule.id, catId, e);
                    }}
                    disabled={!selectedCat}
                  >
                    Approve
                  </Button>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {approvedRules.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              Approved Rules ({approvedRules.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {approvedRules.map((rule) => {
              const cat = categories.find((c) => c.id === rule.categoryId);
              return (
                <div
                  key={rule.id}
                  className="flex items-center gap-3 text-sm"
                >
                  <span className="font-medium">{rule.merchantDomain}</span>
                  <span className="text-muted-foreground">&rarr;</span>
                  {cat && (
                    <Badge
                      variant="outline"
                      style={{
                        borderColor: cat.color,
                        color: cat.color,
                      }}
                    >
                      {cat.name}
                    </Badge>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
