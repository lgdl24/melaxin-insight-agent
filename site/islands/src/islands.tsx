// React islands for two pages: a Bklit UI ring chart (customer review sentiment) and a
// Kokonut UI metric card (ingredient interest). site.js passes the data it already shows.
import type { ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Ring } from "./vendor/bklit/charts/ring";
import { RingCenter } from "./vendor/bklit/charts/ring-center";
import { RingChart } from "./vendor/bklit/charts/ring-chart";
import MetricCard, { type MetricPoint } from "./vendor/kokonut/metric-card";

const roots = new WeakMap<Element, Root>();
function render(node: Element, element: ReactElement) {
  let root = roots.get(node);
  if (!root) {
    root = createRoot(node);
    roots.set(node, root);
  }
  root.render(element);
}

interface RingItem {
  label: string;
  value: number;
  color: string;
}

declare global {
  interface Window {
    Islands: {
      sentimentRing(node: Element, props: { items: RingItem[]; total: number; label: string; size?: number }): void;
      interestCard(node: Element, props: { label: string; segments: string[]; data: MetricPoint[]; periods: number[]; defaultPeriod: number }): void;
    };
  }
}

window.Islands = {
  sentimentRing(node, { items, total, label, size = 232 }) {
    const data = items.map((x) => ({ ...x, maxValue: total }));
    render(
      node,
      <RingChart baseInnerRadius={44} data={data} ringGap={5} size={size} strokeWidth={12}>
        {data.map((x, i) => (
          <Ring index={i} key={x.label} />
        ))}
        <RingCenter defaultLabel={label} suffix="건" />
      </RingChart>
    );
  },
  interestCard(node, props) {
    render(node, <MetricCard events={[]} format="number" {...props} />);
  },
};
