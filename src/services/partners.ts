import { ApiError, apiRequest, resolveApiImage, type ApiList } from "./api";
import { groupPartnersByTier, type PartnerTier } from "@/datas/partner-tiers";
export interface PartnerContribution {
  id: string;
  title: string;
  type: "money" | "in_kind";
  paymentMethod: "cash" | "bank_transfer" | null;
  amount: number | null;
  itemName: string;
  quantity: number | null;
  estimatedValue: number | null;
  contributionDate: string;
  description: string;
  eventId: string | null;
  images: string[];
}
export interface Partner {
  id: string;
  name: string;
  tier?: PartnerTier | null;
  tiers?: PartnerTier[];
  displayTier?: PartnerTier | null;
  logo: string;
  industry: string;
  description: string;
  address: string;
  website: string;
  updatedAt: string;
  totalAmount: number;
  contributionCount: number;
  selectedContribution?: PartnerContribution | null;
  contributions?: PartnerContribution[];
  latestContributions?: Pick<
    PartnerContribution,
    | "id"
    | "title"
    | "type"
    | "amount"
    | "itemName"
    | "quantity"
    | "contributionDate"
  >[];
}
export interface PartnerSummary {
  totalPartners: number;
  totalAmount: number;
  contributionCount: number;
  inKindCount: number;
  estimatedValue: number;
}
type PartnerList = ApiList<Partner> & { summary: PartnerSummary };
const mapPartner = (p: Partner): Partner => ({
  ...p,
  logo: resolveApiImage(p.logo) || "",
  selectedContribution: p.selectedContribution
    ? {
        ...p.selectedContribution,
        images: p.selectedContribution.images.map(
          (i) => resolveApiImage(i) || "",
        ),
      }
    : null,
  contributions: p.contributions?.map((c) => ({
    ...c,
    images: c.images.map((i) => resolveApiImage(i) || ""),
  })),
});
export async function getPartners(search: string, sort: string, page: number) {
  const pageSize = 20;
  const query = new URLSearchParams({
    search,
    sort,
    groupBy: "tier",
    page: String(page),
    limit: String(pageSize),
  });
  const load = () => apiRequest<PartnerList>(`public/partners?${query}`, {
    cache: "no-store",
  });
  let result: PartnerList;
  try {
    result = await load();
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 400) throw error;
    // Older API versions return the stored tier and reject the groupBy parameter.
    query.delete("groupBy");
    query.set("page", "1");
    query.set("limit", "100");
    const first = await load();
    const rows = [...first.data];
    const pages = Math.ceil(first.pagination.total / first.pagination.limit);
    for (let next = 2; next <= pages; next++) {
      query.set("page", String(next));
      rows.push(...(await load()).data);
    }
    const start = (page - 1) * pageSize;
    const placements = groupPartnersByTier(rows).flatMap(({ tier, rows }) =>
      rows.map((row) => ({ ...row, displayTier: tier === "unranked" ? null : tier })),
    );
    result = {
      ...first,
      data: placements.slice(start, start + pageSize),
      pagination: { page, limit: pageSize, total: placements.length },
    };
  }
  return { ...result, data: result.data.map(mapPartner) };
}
export async function getPartner(
  id: string,
  page: number,
  contributionId?: string,
) {
  const result = await apiRequest<{
    data: Partner;
    pagination: ApiList<Partner>["pagination"];
  }>(
    `public/partners/${encodeURIComponent(id)}?page=${page}&limit=20${contributionId ? "&contributionId=" + encodeURIComponent(contributionId) : ""}`,
    { cache: "no-store" },
  );
  return { ...result, data: mapPartner(result.data) };
}
