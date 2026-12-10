import type { Member } from "@/datas/types";
import { apiRequest, resolveApiImage } from "./api";
import type { ApiData, ApiList } from "./api";

export interface MemberIdentity {
  zaloUserId: string;
  linked: boolean;
  verificationStatus?: "unverified";
  member: Member | null;
  user?: { id: string; name: string; avatar: string; phone: string | null };
  sdkAvatar?: string;
  memberAvatar?: { registrationId: string; memberId: string; avatar: string };
  phoneNotice?: string;
}

export async function getMemberIdentity(token: string): Promise<MemberIdentity> {
  return (await apiRequest<ApiData<MemberIdentity>>("member/identity", { headers: { Authorization: `Bearer ${token}` } })).data;
}

export async function getMemberDirectory(token: string): Promise<Member[]> {
  const members: Member[] = [];
  for (let page = 1; ; page += 1) {
    const result = await apiRequest<ApiList<Member>>(`member/members?page=${page}&limit=100`, { headers: { Authorization: `Bearer ${token}` } });
    if (!Array.isArray(result.data) || !Number.isFinite(result.pagination?.total)) throw new Error("Danh bạ trả về không hợp lệ.");
    members.push(...result.data);
    if (members.length >= result.pagination.total) return members;
    if (!result.data.length) throw new Error("Chưa tải được đầy đủ danh bạ. Vui lòng thử lại.");
  }
}

const profileTokenKey = "tanson-zalo-profile-token";
let profileToken = "";

function profileHeaders() {
  if (!profileToken) {
    try {
      const saved = localStorage.getItem(profileTokenKey) || "";
      if (/^[a-f0-9]{64}$/.test(saved)) {
        profileToken = saved;
      } else {
        const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, "0")).join("");
        localStorage.setItem(profileTokenKey, token);
        profileToken = token;
      }
    } catch {
      throw new Error("Thiết bị chưa lưu được mã hồ sơ. Vui lòng thử lại.");
    }
  }
  return { Authorization: `Bearer ${profileToken}` };
}

async function readZaloSdkProfile(requestConsent: boolean) {
  const { authorize, getSetting, getUserInfo } = await import("zmp-sdk/apis");
  let profile: { id: string; name: string; avatar?: string };
  try {
    const { authSetting } = await getSetting({});
    const granted = !authSetting["scope.userInfo"] && requestConsent
      ? await authorize({ scopes: ["scope.userInfo"] })
      : authSetting;
    if (!granted["scope.userInfo"]) throw new Error("Bạn chưa chia sẻ tên và ảnh đại diện Zalo.");
    profile = (await getUserInfo({ autoRequestPermission: false })).userInfo;
    if (!profile.id || !profile.name?.trim()) throw new Error("Zalo chưa trả tên và ảnh đại diện. Vui lòng thử lại.");
  } catch (error) {
    if (error instanceof Error && /^(Bạn chưa|Zalo chưa)/.test(error.message)) throw error;
    throw new Error("Chưa lấy được tên và ảnh Zalo. Kiểm tra quyền chia sẻ trong Zalo nếu bạn muốn dùng tính năng này.");
  }
  return profile;
}

export interface ZaloProfileChanges {
  name?: string;
  avatar?: string;
}

interface MemberRegistration {
  id: string;
  tokens: string[];
}

async function sendZaloProfile(method: "POST" | "PATCH", zaloUserId: string, fields: ZaloProfileChanges, memberRegistration?: MemberRegistration) {
  const identity = (await apiRequest<ApiData<MemberIdentity>>("public/zalo-profiles/me", {
    method,
    headers: profileHeaders(),
    body: JSON.stringify({ zaloUserId, ...fields, memberRegistration }),
  })).data;
  if (identity.verificationStatus !== "unverified" || identity.user?.id !== zaloUserId || !identity.user.name)
    throw new Error("Chưa lưu được thông tin Zalo. Vui lòng thử lại.");
  const synced = identity.memberAvatar;
  if (memberRegistration && (!synced?.memberId || synced.registrationId !== memberRegistration.id || !synced.avatar))
    throw new Error("Chưa xác nhận được ảnh hội viên đã đồng bộ. Vui lòng thử lại.");
  return {
    ...identity,
    linked: false,
    member: null,
    memberAvatar: synced ? { ...synced, avatar: resolveApiImage(synced.avatar) || synced.avatar } : undefined,
  };
}

export async function saveZaloSdkProfile() {
  const profile = await readZaloSdkProfile(true);
  const identity = await sendZaloProfile("POST", profile.id, { name: profile.name.trim(), avatar: profile.avatar || "" });
  return { identity, members: [] as Member[] };
}

export async function updateZaloSdkProfile(zaloUserId: string, changes: ZaloProfileChanges, memberRegistration?: MemberRegistration) {
  const profile = await readZaloSdkProfile(false);
  if (profile.id !== zaloUserId) throw new Error("Tài khoản Zalo đã thay đổi. Vui lòng mở lại trang Cá nhân.");
  return sendZaloProfile("PATCH", zaloUserId, changes, memberRegistration);
}
