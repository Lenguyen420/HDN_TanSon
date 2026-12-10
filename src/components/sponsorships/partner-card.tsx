import ContentListItem from "@/components/shared/content-list-item";
import { formatDate, formatMoney } from "@/components/shared/format";
import type { Partner } from "@/services/partners";

interface PartnerCardProps {
  partner: Partner;
  onOpenPartner?: (id: string) => void;
}

export default function PartnerCard({
  partner: p,
  onOpenPartner,
}: PartnerCardProps) {
  const openPartner = () => onOpenPartner?.(p.id);

  return (
    <article className="surface-card partner-list-card">
      <ContentListItem
        categoryTitle="Đơn vị đồng hành"
        article={{
          id: p.id,
          title: p.name,
          image: p.logo,
          topic: p.industry || "Đơn vị đồng hành",
          publishedAt: p.updatedAt?.slice(0, 10) || "",
          summary: `${formatMoney(p.totalAmount)} · ${p.contributionCount} lượt đóng góp · Xem chi tiết`,
          paragraphs: [],
        }}
        onSelect={openPartner}
      />
      <div className="partner-recent">
        <h3>Đã đóng góp</h3>
        {p.latestContributions?.length ? (
          <ul>
            {p.latestContributions.map((item) => (
              <li key={item.id}>
                <strong>{item.title}</strong>
                <span>
                  {item.type === "money"
                    ? formatMoney(item.amount || 0)
                    : `${item.itemName} · Số lượng: ${item.quantity}`}
                </span>
                <small>{formatDate(item.contributionDate)}</small>
              </li>
            ))}
          </ul>
        ) : (
          <p>
            {p.contributionCount
              ? "Mở lịch sử để xem các khoản đóng góp."
              : "Chưa có khoản đóng góp công khai."}
          </p>
        )}
        <button className="primary-button" onClick={openPartner}>
          Xem lịch sử đóng góp ({p.contributionCount}) →
        </button>
      </div>
    </article>
  );
}
