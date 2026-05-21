import { useEffect, useRef } from "react";
import { apiUrl } from "@/lib/api";
import type { PredictionCard } from "@/components/app/PredictionCardsStrip";

type Alert = {
  id?: string;
  severity: string;
  message: string;
  source?: string;
  stars?: number;
  excerpt?: string;
};

type Handlers = {
  onCard?: (card: PredictionCard) => void;
  onAlert?: (alert: Alert) => void;
  onTick?: (summary: { tick_at: string; review_count: number; alert_count: number; prediction_count: number }) => void;
  onReady?: () => void;
};

export function useAgentStream(businessId: string | null | undefined, handlers: Handlers) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    if (!businessId) return;
    const url = apiUrl(`/api/business/${businessId}/stream`);
    const es = new EventSource(url);

    es.addEventListener("ready", () => handlersRef.current.onReady?.());
    es.addEventListener("prediction_card", (e) => {
      try {
        handlersRef.current.onCard?.(JSON.parse((e as MessageEvent).data));
      } catch {
        /* malformed */
      }
    });
    es.addEventListener("alert", (e) => {
      try {
        handlersRef.current.onAlert?.(JSON.parse((e as MessageEvent).data));
      } catch {
        /* malformed */
      }
    });
    es.addEventListener("tick_complete", (e) => {
      try {
        handlersRef.current.onTick?.(JSON.parse((e as MessageEvent).data));
      } catch {
        /* malformed */
      }
    });
    es.onerror = () => {
      /* EventSource auto-reconnects with exponential backoff */
    };

    return () => es.close();
  }, [businessId]);
}
