const { test } = require("node:test");
const assert = require("node:assert/strict");
const { build } = require("esbuild");
test("protected tab navigation waits for consent and database save", async (t) => {
  const {outputFiles} = await build({
    entryPoints: ["src/components/app-shell.tsx"], bundle: true, write: false, platform: "node", format: "esm", jsx: "automatic",
    plugins: [{name: "navigation-harness", setup(build) {
      build.onResolve({filter: /^(react|react\/jsx-runtime|zmp-ui|@\/)/}, args => ({path: args.path, namespace: "harness"}));
      build.onLoad({filter: /.*/, namespace: "harness"}, ({path}) => {
        let contents;
        if (path === "react") contents = `
          export function useState(initial) {
            const h = globalThis.navigationHarness, i = h.index++;
            if (!(i in h.values)) h.values[i] = i === 0 ? h.data : typeof initial === "function" ? initial() : initial;
            return [h.values[i], value => { h.values[i] = typeof value === "function" ? value(h.values[i]) : value; }];
          }
          export function useRef(value) { const h = globalThis.navigationHarness, i = h.index++; return h.values[i] ??= {current: value}; }
          export const useMemo = fn => fn();
          export const useEffect = (fn, deps) => globalThis.navigationHarness.effects?.push({ fn, deps });
          export const useLayoutEffect = () => {};
        `;
        else if (path === "react/jsx-runtime") contents = 'export const jsx = (type, props) => ({type, props}); export const jsxs = jsx; export const Fragment = "fragment";';
        else if (path.endsWith("shared/use-trade-notifications")) contents = 'export default () => ({notifications: globalThis.navigationHarness.tradeNotices || [], error: ""});';
        else if (path.endsWith("services/trade")) contents = 'export const tradeRequest = async () => ({});';
        else if (path.endsWith("shared/use-public-notifications")) contents = 'export default () => ({notifications: globalThis.navigationHarness.publicNotices || [], error: ""});';
        else if (path.endsWith("shared/use-registration-notifications")) contents = 'export default () => { const h = globalThis.navigationHarness; return {notifications: [], profiles: h.registrationProfiles || [], setProfiles: (value) => { h.registrationProfiles = typeof value === "function" ? value(h.registrationProfiles || []) : value; }, error: ""}; };';
        else if (path.endsWith("shared/use-event-updates")) contents = 'export default () => ({notifications: [], participations: [], setParticipations: () => {}, loading: false, error: ""});';
        else if (path.endsWith("fees/use-fees")) contents = 'export default (_enabled, initialDueId) => ({initialDueId});';
        else if (path.endsWith("sponsorships/use-partners")) contents = 'export default (_active, partnerId) => ({partnerId, setHistoryPage: () => {}});';
        else if (path.endsWith("map/use-localgo")) contents = 'export default () => ({view: {kind: "browse"}});';
        else if (path === "zmp-ui") contents = 'export const Page = "page";';
        else if (path === "@/datas/features") contents = 'export const features = {get zaloAuthentication() {return globalThis.navigationHarness.authEnabled !== false;}};';
        else if (path.endsWith("services/event-history")) contents = 'export const buildEventHistory = () => [];';
        else if (path.endsWith("services/mini-app")) contents = 'export const openTanSonMiniApp = async () => {};';
        else if (path.endsWith("services/event-workspace")) contents = 'export const getEventAttendance = async () => null; export const checkInEvent = async () => ({}); export const joinEvent = async () => ({}); export const openEventFile = async () => {};';
        else if (path.endsWith("services/member-access")) contents = 'export const saveZaloSdkProfile = () => globalThis.navigationHarness.authenticate(); export const updateZaloSdkProfile = (...args) => globalThis.navigationHarness.updateProfile(...args);';
        else if (path.endsWith("services/registration-notifications")) contents = 'export const updateRegistrationProfile = async () => []; export const syncRegistrationAvatar = async () => []; export const registrationTokens = () => globalThis.navigationHarness.registrationTokens || []; export const getRegistrationUpdates = async () => ({ profiles: globalThis.navigationHarness.freshRegistrationProfiles || [] }); export const announceRegistrationSubmitted = () => {};';
        else if (path.endsWith("services/profile")) contents = 'export const readProfileEdits = () => null; export const applyProfileEdits = data => data; export const saveProfileEdits = () => {};';
        else if (path.endsWith("services/association")) contents = 'export const getAppData = async (options) => globalThis.navigationHarness.loadData?.(options) ?? globalThis.navigationHarness.data;';
        else if (path.endsWith("services/notifications")) contents = 'export const readNotificationState = () => ({}); export const saveNotificationState = () => true; export const mergeNotifications = (publicNotices, privateNotices) => [...privateNotices, ...publicNotices];';
        else contents = 'export default ' + JSON.stringify(path) + ';';
        return {contents, loader: "js"};
      });
    }}]
  });
  const {default: AppShell} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
  const saved = () => ({identity: {user: {id: "123", name: "Tên đã lưu"}, member: null}});
  const reset = () => { global.navigationHarness = {index: 0, values: [], data: {isDemo: false, members: [], profile: {}, notifications: [], association: {}, content: {events: {articles: []}}, utilityPages: {}}, authenticate: async () => saved()}; };
  const render = () => { global.navigationHarness.index = 0; return AppShell(); };
  function find(node, predicate) {
    if (!node || typeof node !== "object") return null;
    if (predicate(node)) return node;
    for (const child of [node.props?.children].flat(Infinity)) { const hit = find(child, predicate); if (hit) return hit; }
    return null;
  }
  const nav = () => find(render(), node => node.type === "@/components/bottom-navigation").props;
  t.after(() => { delete global.navigationHarness; });
  await t.test("public notifications open without OA or Zalo authentication", async () => {
    reset(); let calls = 0;
    global.navigationHarness.authenticate = async () => {calls++;throw Error("Should not authenticate");};
    global.navigationHarness.publicNotices = [{id:"content-news-1", title:"Tin mới", unread:true, date:"2026-11-13"}];
    await nav().onChange("notifications");
    assert.equal(nav().activeTab,"notifications");
    const page=find(render(),node=>node.type === "@/pages/notifications/notifications");
    assert.equal(page.props.data.notifications[0].id,"content-news-1");
    assert.equal(calls,0);
  });
  await t.test("public trade notices open the published post without OA and private pending notices open owner management", async () => {
    for (const privateNotice of [false,true]) {
      reset();let calls=0;global.navigationHarness.authenticate=async()=>{calls++;throw Error("Should not authenticate");};
      const notice={id:"trade-notice",title:"Tin giao thương",unread:true,date:"2026-11-13",tradePostId:"post-id",tradeManaged:privateNotice};
      if(privateNotice)global.navigationHarness.tradeNotices=[notice];else global.navigationHarness.publicNotices=[notice];
      await nav().onChange("notifications");
      find(render(),node=>node.type==="@/pages/notifications/notifications").props.onOpenNotification(notice.id);
      const trade=find(render(),node=>node.type==="@/pages/trade/trade");
      assert.equal(trade.props.initialTradePostId,"post-id");assert.equal(trade.props.initialTradeManaged,privateNotice);assert.equal(calls,0);
    }
  });
  await t.test("Home opens the selected directory and keeps the Members tab on the full list", async () => {
    reset();
    const home = () => find(render(), node => node.type === "@/pages/home/home");
    const members = () => find(render(), node => node.type === "@/pages/members/members");

    for (const scope of ["board", "all"]) {
      home().props.onOpenMemberDirectory(scope);
      assert.equal(members().props.scope, scope);
      assert.equal(home(), null);
      members().props.onBack();
      assert.ok(home());
    }

    home().props.onOpenMemberDirectory("board");
    await nav().onChange("members");
    assert.equal(nav().activeTab, "members");
    assert.equal(members().props.scope ?? "all", "all");
  });
  await t.test("opening About from Home loads events before visiting the event list", async () => {
    reset();
    const harness = global.navigationHarness;
    const home = find(render(), (node) => node.type === "@/pages/home/home");
    home.props.onOpenUtility("about");
    const events = [{ id: "upcoming-event" }, { id: "past-event" }];
    let requested;
    harness.loadData = ({ resources }) => {
      requested = resources;
      return { ...harness.data, content: { events: { articles: events } } };
    };
    harness.effects = [];
    render();
    const loadAppData = harness.effects.find(({ deps }) => deps?.some((dep) => typeof dep === "string" && dep.split(",").includes("settings")))?.fn;
    assert.ok(loadAppData);
    const cleanup = loadAppData();
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(requested, ["events", "settings"]);
    const about = find(render(), (node) => node.type === "@/pages/about/about");
    assert.deepEqual(about.props.data.content.events.articles, events);
    cleanup();
  });
  await t.test("web preview opens profile and registration without invoking Zalo", async () => {
    reset();
    global.navigationHarness.authEnabled = false;
    let calls = 0;
    global.navigationHarness.authenticate = async () => { calls++; throw Error("Zalo unavailable on web"); };
    await nav().onChange("profile");
    assert.equal(nav().activeTab, "profile");
    await nav().onChange("register");
    assert.equal(nav().activeTab, "register");
    assert.equal(calls, 0);
  });
  await t.test("deduplicates requests and reuses the saved profile for either tab", async () => {
    reset(); let resolve, calls = 0;
    global.navigationHarness.authenticate = () => { calls++; return new Promise(r => {resolve = r;}); };
    const pending = nav().onChange("profile");
    assert.equal(calls, 1);
    assert.equal(nav().activeTab, "home");
    await nav().onChange("register");
    assert.equal(calls, 1);
    resolve(saved()); await pending;
    assert.equal(nav().activeTab, "profile");
    await nav().onChange("register");
    assert.equal(nav().activeTab, "register"); assert.equal(calls, 1);
  });
  await t.test("refusal or database failure keeps the current page and allows retry", async () => {
    for (const tab of ["profile", "register"]) {
      reset();
      global.navigationHarness.authenticate = async () => { throw Error("Không lưu được thông tin"); };
      await nav().onChange(tab);
      assert.equal(nav().activeTab, "home");
      assert.ok(find(render(), node => node.props?.role === "alert"));
      global.navigationHarness.authenticate = async () => saved();
      await nav().onChange(tab); assert.equal(nav().activeTab, tab);
    }
  });
  await t.test("saving an edit updates the personal display without replacing the registration avatar", async () => {
    reset();
    const harness = global.navigationHarness;
    harness.authenticate = async () => ({ identity: { ...saved().identity, sdkAvatar: "original-avatar" } });
    harness.updateProfile = async (id, changes) => {
      assert.equal(id, "123");
      assert.deepEqual(changes, { name: "Tên mới", avatar: "custom-avatar" });
      return { user: { id, ...changes }, sdkAvatar: "original-avatar", member: null };
    };
    const profile = () => find(render(), node => node.type === "@/pages/profile/profile");
    await nav().onChange("profile");
    profile().props.onEditZalo();
    const editor = find(render(), node => node.type === "@/pages/profile-edit/profile-edit");
    await editor.props.onSaveZalo({ name: "Tên mới", avatar: "custom-avatar" });
    assert.equal(profile().props.data.zaloUser.name, "Tên mới");
    assert.equal(profile().props.data.zaloUser.avatar, "custom-avatar");
    assert.equal(profile().props.data.registration.avatar, "original-avatar");
    assert.match(profile().props.saveMessage, /Đã lưu/);
  });
  await t.test("private profile without avatar preserves the public directory portrait", async () => {
    reset();
    global.navigationHarness.data.members = [{id:"m1",name:"Hội viên",avatar:"https://example.com/member.jpg"}];
    global.navigationHarness.registrationProfiles = [{id:"r1",status:"approved",member:{id:"m1",name:"Hội viên",company:"Công ty"}}];
    const home = find(render(), node => node.type === "@/pages/home/home");
    assert.equal(home.props.data.members.find(member => member.id === "m1").avatar, "https://example.com/member.jpg");
  });
  await t.test("a new personal portrait updates the linked member in the directory immediately", async () => {
    reset();
    const harness = global.navigationHarness;
    const oldAvatar = "https://example.com/old.jpg";
    const avatar = "https://example.com/new.jpg";
    const member = { id: "m1", name: "Hội viên", avatar: oldAvatar, status: "active" };
    harness.data.members = [member];
    harness.registrationTokens = ["receipt"];
    harness.freshRegistrationProfiles = [{ id: "r1", status: "approved", avatar: oldAvatar, member }];
    harness.updateProfile = async (id, changes, registration) => {
      assert.deepEqual(registration, { id: "r1", tokens: ["receipt"] });
      return { user: { id, ...changes }, member: null, memberAvatar: { registrationId: "r1", memberId: "m1", avatar } };
    };
    await nav().onChange("profile");
    find(render(), node => node.type === "@/pages/profile/profile").props.onEditZalo();
    await find(render(), node => node.type === "@/pages/profile-edit/profile-edit").props.onSaveZalo({ avatar: "custom-avatar" });
    await nav().onChange("members");
    const directory = find(render(), node => node.type === "@/pages/members/members");
    assert.equal(directory.props.data.members.find((item) => item.id === "m1").avatar, avatar);
  });

  await t.test("a late consent result does not override a newer navigation", async () => {
    reset(); let resolve;
    global.navigationHarness.authenticate = () => new Promise(r => {resolve = r;});
    const pending = nav().onChange("profile");
    await nav().onChange("notifications");
    resolve(saved()); await pending;
    assert.equal(nav().activeTab, "notifications");
  });
  await t.test("partner notification opens the contribution detail anonymously", async () => {
    reset(); let calls=0;
    global.navigationHarness.authenticate=async()=>{calls++;throw Error("Unexpected consent");};
    global.navigationHarness.publicNotices=[{id:"partner-notice",partnerId:"partner-1",contributionId:"contribution-1",title:"Đồng hành",unread:true}];
    await nav().onChange("notifications");
    find(render(),node=>node.type==="@/pages/notifications/notifications").props.onOpenNotification("partner-notice");
    const detail=find(render(),node=>node.type==="@/pages/partner-detail/partner-detail");
    assert.ok(detail); assert.equal(detail.props.partners.partnerId,"partner-1"); assert.equal(detail.props.contributionId,"contribution-1"); assert.equal(calls,0);
  });
  await t.test("new partner announcement opens the unit without a contribution or Zalo login",async()=>{
    reset();let calls=0;
    global.navigationHarness.authenticate=async()=>{calls++;throw Error("Unexpected consent");};
    global.navigationHarness.publicNotices=[{id:"partner-published-unit",partnerId:"unit",title:"Đơn vị đồng hành mới",unread:true}];
    await nav().onChange("notifications");
    find(render(),node=>node.type==="@/pages/notifications/notifications").props.onOpenNotification("partner-published-unit");
    const detail=find(render(),node=>node.type==="@/pages/partner-detail/partner-detail");
    assert.equal(detail.props.partners.partnerId,"unit");assert.equal(detail.props.contributionId,undefined);assert.equal(calls,0);
  });
  await t.test("fee notification opens its own due without requesting Zalo consent",async()=>{
    reset();let authCalls=0;
    global.navigationHarness.authenticate=async()=>{authCalls++;throw Error("Unexpected consent");};
    global.navigationHarness.publicNotices=[{id:"fee-notice",feeDueId:"due-target",title:"Hội phí",unread:true}];
    await nav().onChange("notifications");
    find(render(),node=>node.type==="@/pages/notifications/notifications").props.onOpenNotification("fee-notice");
    const fees=find(render(),node=>node.type==="@/pages/fees/fees");
    assert.ok(fees);assert.equal(fees.props.fees.initialDueId,"due-target");assert.equal(authCalls,0);
  });
});
