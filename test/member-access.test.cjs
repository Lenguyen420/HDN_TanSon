const { test } = require("node:test");
const assert = require("node:assert/strict");
const { build } = require("esbuild");

test("consented SDK profiles are saved without identity verification", async (t) => {
  global.window = global;
  const storage = new Map();
  Object.defineProperty(global, "localStorage", { configurable: true, value: {
    getItem: (key) => storage.get(key),
    setItem: (key, value) => storage.set(key, value),
  } });
  const originalFetch = global.fetch;
  t.after(() => { global.fetch = originalFetch; delete global.localStorage; delete global.sdkDenied; delete global.sdkGranted; delete global.sdkFailure; delete global.requestedScopes; });
  const {outputFiles} = await build({
    entryPoints: ["src/services/member-access.ts"], bundle: true, write: false, platform: "node", format: "esm",
    define: { "import.meta.env": JSON.stringify({ VITE_API_BASE_URL: "https://behdntanson.vercel.app/api/v1" }) },
    plugins: [{name: "sdk", setup(build) {
      build.onResolve({filter: /^zmp-sdk\/apis$/}, () => ({path: "sdk", namespace: "mock"}));
      build.onLoad({filter: /.*/, namespace: "mock"}, () => ({contents: [
        'export async function getSetting() { if(globalThis.sdkFailure) throw Error("unavailable"); return {authSetting: {"scope.userInfo": !!globalThis.sdkGranted}}; }',
        'export async function authorize({scopes}) { globalThis.requestedScopes=scopes; return {"scope.userInfo": !globalThis.sdkDenied}; }',
        'export async function getUserInfo() { return {userInfo: {id: "123456789", name: "Tên SDK", avatar: "https://example.com/avatar.jpg"}}; }',
        'export async function getAccessToken() { throw Error("Must not request token"); }',
        'export async function getPhoneNumber() { throw Error("Must not request phone"); }'
      ].join('\n')}));
    }}]
  });
  const service = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
  await t.test("permission grant saves only SDK ID/name/avatar and grants no membership", async () => {
    let calls = 0;
    global.fetch = async (url, options) => {
      calls++;
      assert.equal(url, "https://behdntanson.vercel.app/api/v1/public/zalo-profiles/me");
      assert.equal(options.method, "POST");
      assert.match(options.headers.Authorization, /^Bearer [a-f0-9]{64}$/);
      assert.equal(options.headers.Authorization, "Bearer " + storage.get("tanson-zalo-profile-token"));
      const body = JSON.parse(options.body);
      assert.deepEqual(body, {zaloUserId: "123456789", name: "Tên SDK", avatar: "https://example.com/avatar.jpg"});
      return new Response(JSON.stringify({data: {verificationStatus: "unverified", linked: false, member: null, user: {id: body.zaloUserId, name: body.name, avatar: body.avatar, phone: null}}}));
    };
    const result = await service.saveZaloSdkProfile();
    assert.deepEqual(global.requestedScopes, ["scope.userInfo"]);
    assert.equal(calls, 1); assert.equal(result.identity.linked, false);
    assert.equal(result.identity.user.name, "Tên SDK"); assert.deepEqual(result.members, []);
  });
  await t.test("existing permission does not show an extra consent request", async () => {
    global.sdkGranted = true; global.requestedScopes = undefined;
    await service.saveZaloSdkProfile();
    assert.equal(global.requestedScopes, undefined); delete global.sdkGranted;
  });
  await t.test("denial and unavailable SDK never write a profile", async () => {
    global.fetch = () => { throw Error("Unexpected write"); };
    global.sdkDenied = true;
    await assert.rejects(service.saveZaloSdkProfile(), /Bạn chưa chia sẻ/); delete global.sdkDenied;
    global.sdkFailure = true;
    await assert.rejects(service.saveZaloSdkProfile(), /Kiểm tra quyền chia sẻ/); delete global.sdkFailure;
  });
  await t.test("database failure does not claim the profile was saved", async () => {
    global.fetch = async () => new Response(JSON.stringify({message: "Database unavailable"}), {status: 503});
    await assert.rejects(service.saveZaloSdkProfile(), /Database unavailable/);
  });
  await t.test("editing requires consent and sends only changed fields with the same device code", async () => {
    global.fetch = () => { throw Error("Unexpected write"); };
    global.requestedScopes = undefined;
    await assert.rejects(service.updateZaloSdkProfile("123456789", { name: "Tên riêng" }), /Bạn chưa chia sẻ/);
    assert.equal(global.requestedScopes, undefined);
    global.sdkGranted = true;
    await assert.rejects(service.updateZaloSdkProfile("987654321", { name: "Tên riêng" }), /Tài khoản Zalo đã thay đổi/);
    global.fetch = async (url, options) => {
      assert.match(url, /\/public\/zalo-profiles\/me$/);
      assert.equal(options.method, "PATCH");
      assert.equal(options.headers.Authorization, "Bearer " + storage.get("tanson-zalo-profile-token"));
      assert.deepEqual(JSON.parse(options.body), { zaloUserId: "123456789", name: "Tên riêng" });
      return new Response(JSON.stringify({ data: { verificationStatus: "unverified", user: { id: "123456789", name: "Tên riêng" } } }));
    };
    assert.equal((await service.updateZaloSdkProfile("123456789", { name: "Tên riêng" })).user.name, "Tên riêng");
  });
});
