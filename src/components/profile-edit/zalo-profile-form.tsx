import { useRef, useState } from "react";
import MemberPhoto from "@/components/shared/member-photo";
import PageToolbar from "@/components/shared/page-toolbar";
import type { AppData } from "@/datas/types";
import type { ZaloProfileChanges } from "@/services/member-access";
import { prepareProfileAvatar } from "@/services/profile";

interface ZaloProfileFormProps {
  user: NonNullable<AppData["zaloUser"]>;
  onBack: () => void;
  onSave: (changes: ZaloProfileChanges) => Promise<void>;
}

export default function ZaloProfileForm({ user, onBack, onSave }: ZaloProfileFormProps) {
  const [name, setName] = useState(user.name);
  const [avatar, setAvatar] = useState<string>();
  const [error, setError] = useState("");
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const trimmedName = name.trim();
  const hasChanges = trimmedName !== user.name || Boolean(avatar);
  const back = () => { if (!busy.current) onBack(); };

  const selectAvatar = async (file?: File) => {
    if (!file || busy.current) return;
    busy.current = true;
    setProcessing(true);
    setError("");
    try {
      setAvatar(await prepareProfileAvatar(file));
    } catch (error) {
      setError(error instanceof Error ? error.message : "Không đọc được ảnh đã chọn.");
    } finally {
      busy.current = false;
      setProcessing(false);
    }
  };

  return (
    <main className="profile-edit-page">
      <PageToolbar title="Chỉnh sửa hồ sơ cá nhân" onBack={back} />
      <div className="profile-edit-body">
        <form className="surface-card profile-editor-form" onSubmit={async (event) => {
          event.preventDefault();
          if (busy.current || !hasChanges) return;
          if (!trimmedName || trimmedName.length > 150) {
            setError("Vui lòng nhập tên từ 1 đến 150 ký tự.");
            return;
          }
          busy.current = true;
          setSaving(true);
          setError("");
          try {
            await onSave({
              ...(trimmedName === user.name ? {} : { name: trimmedName }),
              ...(avatar ? { avatar } : {}),
            });
          } catch (error) {
            setError(error instanceof Error ? error.message : "Chưa lưu được hồ sơ. Vui lòng thử lại.");
          } finally {
            busy.current = false;
            setSaving(false);
          }
        }}>
          <div className="personal-summary">
            <MemberPhoto member={{ id: user.id, name: trimmedName || user.name, avatar: avatar || user.avatar, initials: "", company: "", position: "", isBoard: false }} />
            <div className="form-field">
              <label htmlFor="zalo-profile-avatar">Ảnh đại diện</label>
              <input id="zalo-profile-avatar" type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" disabled={processing || saving} onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                void selectAvatar(file);
              }} />
            </div>
          </div>
          {avatar && <p className="form-note">Ảnh mới sẽ hiển thị trong danh bạ Hội viên nếu thiết bị này đã liên kết với hồ sơ hội viên đang hoạt động.</p>}
          <div className="form-field">
            <label htmlFor="zalo-profile-name">Tên hiển thị</label>
            <input id="zalo-profile-name" autoComplete="name" required maxLength={150} disabled={saving} value={name} onChange={(event) => setName(event.target.value)} />
          </div>
          {processing && <p role="status">Đang xử lý ảnh…</p>}
          {error && <p className="profile-edit-error" role="alert">{error}</p>}
          <div className="profile-form-actions">
            <button type="button" className="profile-cancel" disabled={processing || saving} onClick={back}>Hủy</button>
            <button type="submit" className="primary-button" disabled={processing || saving || !hasChanges}>{saving ? "Đang lưu…" : "Lưu thay đổi"}</button>
          </div>
        </form>
      </div>
    </main>
  );
}
