import PageToolbar from "@/components/shared/page-toolbar";
import { association } from "@/datas/association";
import { privacySections } from "@/datas/privacy";

export default function Policies({ onBack, onContact }: { onBack: () => void; onContact: () => void }) {
  return (
    <main>
      <PageToolbar title="Điều khoản & chính sách" subtitle={`${association.name} ${association.locality}`} onBack={onBack} />
      <div className="personal-workspace-body">
        <section className="surface-card privacy-sections">
          <p>Ứng dụng cung cấp thông tin, tiếp nhận hồ sơ và kết nối hội viên.</p>
          {privacySections.map(({ title, text }) => (
            <section key={title}>
              <h2>{title}</h2>
              <p>{text}</p>
            </section>
          ))}
          <button className="primary-button" type="button" onClick={onContact}>Liên hệ Ban thư ký Hội</button>
        </section>
      </div>
    </main>
  );
}
