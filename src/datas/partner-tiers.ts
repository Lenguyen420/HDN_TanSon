export const partnerTierLabels = {
  main: "Đồng hành chính",
  gold: "Đồng hành vàng",
  silver: "Đồng hành bạc",
  bronze: "Đồng hành đồng",
  unranked: "Chưa phân hạng",
} as const;

export type PartnerTier = Exclude<keyof typeof partnerTierLabels, "unranked">;
type PartnerGroup = PartnerTier | "unranked";
type RankedPartner = {
  tier?: PartnerTier | null;
  tiers?: PartnerTier[];
  displayTier?: PartnerTier | null;
};

export function getPartnerTiers(partner: RankedPartner): PartnerTier[] {
  return partner.tiers ?? (partner.tier ? [partner.tier] : []);
}

export function groupPartnersByTier<T extends RankedPartner>(partners: T[]) {
  return (Object.keys(partnerTierLabels) as PartnerGroup[]).map((tier) => ({
    tier,
    title: partnerTierLabels[tier],
    rows: partners.filter((partner) => {
      if (partner.displayTier !== undefined)
        return (partner.displayTier ?? "unranked") === tier;
      const tiers = getPartnerTiers(partner);
      return tier === "unranked" ? !tiers.length : tiers.includes(tier);
    }),
  }));
}
