import React, { useEffect, useRef, useState } from "react";
import { Search, MoreVertical, Paperclip, Smile, Send, Mic, Phone, Video, ArrowRight, User, CheckCheck, Loader2 } from "lucide-react";
import { collection, doc, getDoc, onSnapshot, orderBy, query, setDoc, addDoc, serverTimestamp } from "firebase/firestore";
import { onAuthStateChanged, signInAnonymously } from "firebase/auth";
import { auth, db } from "./firebase";
import "./App.css";

const AVATAR = "https://api.dicebear.com/9.x/avataaars/svg?seed=";
const chatId = (a, b) => [a, b].sort().join("_");
const time = (ts) => {
  if (!ts) return "";
  const d = typeof ts.toDate === "function" ? ts.toDate() : new Date(ts);
  return d.toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" });
};

export default function App() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState(null);
  const [users, setUsers] = useState([]);
  const [activeChat, setActiveChat] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState("");
  const [search, setSearch] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      try {
        if (!u) await signInAnonymously(auth);
        else { setUser(u); setAuthReady(true); }
      } catch (e) {
        console.error(e);
        setError("تعذر تسجيل الدخول. فعّل Anonymous Authentication في Firebase.");
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const s = await getDoc(doc(db, "users", user.uid));
        setProfile(s.exists() ? s.data() : null);
      } catch (e) {
        console.error(e);
        setError("تعذر الوصول إلى Firestore.");
      } finally { setLoadingProfile(false); }
    })();
  }, [user]);

  useEffect(() => {
    if (!user || !profile) return;
    const unsub = onSnapshot(collection(db, "users"), (s) => {
      setUsers(s.docs.map(d => ({ id: d.id, ...d.data() })).filter(u => u.uid !== user.uid).sort((a,b) => String(a.name).localeCompare(String(b.name), "ar")));
    }, (e) => { console.error(e); setError("تعذر تحميل المستخدمين. تحقق من قواعد Firestore."); });
    return () => unsub();
  }, [user, profile]);

  useEffect(() => {
    if (!user || !activeChat) { setMessages([]); return; }
    const ref = collection(db, "chats", chatId(user.uid, activeChat.uid), "messages");
    const unsub = onSnapshot(query(ref, orderBy("timestamp", "asc")), (s) => {
      setMessages(s.docs.map(d => ({ id: d.id, ...d.data() })));
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    }, (e) => { console.error(e); setError("تعذر تحميل الرسائل. تحقق من قواعد Firestore."); });
    return () => unsub();
  }, [user, activeChat]);

  async function createProfile(e) {
    e.preventDefault();
    if (!user) return;
    const name = String(new FormData(e.currentTarget).get("name") || "").trim();
    if (name.length < 2) return setError("اكتب اسمًا مكونًا من حرفين على الأقل.");
    try {
      const data = { uid: user.uid, name, avatar: AVATAR + encodeURIComponent(user.uid), createdAt: serverTimestamp(), lastSeen: serverTimestamp() };
      await setDoc(doc(db, "users", user.uid), data);
      setProfile({ ...data, avatar: AVATAR + encodeURIComponent(user.uid) });
      setError("");
    } catch (e) { console.error(e); setError("تعذر إنشاء الملف الشخصي. تحقق من قواعد Firestore."); }
  }

  async function sendMessage(e) {
    e?.preventDefault();
    if (!user || !activeChat || !newMessage.trim() || sending) return;
    const text = newMessage.trim();
    setNewMessage(""); setSending(true); setError("");
    try {
      await addDoc(collection(db, "chats", chatId(user.uid, activeChat.uid), "messages"), {
        text, senderId: user.uid, receiverId: activeChat.uid, timestamp: serverTimestamp()
      });
    } catch (e) { console.error(e); setNewMessage(text); setError("تعذر إرسال الرسالة."); }
    finally { setSending(false); }
  }

  if (!authReady || loadingProfile) return <div className="loading-screen" dir="rtl"><Loader2 className="spin" size={50}/><h2>جاري الاتصال...</h2></div>;

  if (!profile) return (
    <div className="profile-screen" dir="rtl">
      <div className="profile-card"><div className="profile-logo"><User size={42}/></div><h1>مرحبًا بك</h1><p>أنشئ ملفك الشخصي للبدء بالمراسلة.</p>{error && <div className="error-box">{error}</div>}<form onSubmit={createProfile}><input name="name" placeholder="اكتب اسمك هنا..." maxLength="40" required/><button type="submit">دخول</button></form></div>
    </div>
  );

  const filtered = users.filter(u => String(u.name || "").toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="app" dir="rtl">
      <aside className={`sidebar ${mobileOpen ? "mobile-hidden" : ""}`}>
        <header className="sidebar-header"><div className="my-profile"><img src={profile.avatar} alt={profile.name}/><div><strong>{profile.name}</strong><small>متصل الآن</small></div></div><div className="header-actions"><button><User size={21}/></button><button><MoreVertical size={21}/></button></div></header>
        <div className="search-area"><div className="search-box"><Search size={19}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="بحث أو بدء دردشة جديدة"/></div></div>
        <div className="contacts">{filtered.length === 0 ? <div className="empty-state"><User size={45}/><p>{search ? "لا توجد نتائج للبحث." : "لا يوجد مستخدمون آخرون حاليًا."}</p><small>افتح التطبيق في جهاز آخر أو أرسله لصديق للبدء.</small></div> : filtered.map(u => <button className={`contact ${activeChat?.uid === u.uid ? "active" : ""}`} key={u.uid} onClick={() => {setActiveChat(u);setMobileOpen(true);}}><img src={u.avatar} alt={u.name}/><div className="contact-info"><div className="contact-title"><strong>{u.name}</strong><span>متصل</span></div><p>انقر لبدء المراسلة</p></div></button>)}</div>
      </aside>

      <main className={`chat ${!mobileOpen ? "mobile-chat-hidden" : ""}`}>
        {!activeChat ? <div className="welcome"><div className="welcome-icon"><Send size={55}/></div><h1>تطبيق الدردشة</h1><p>اختر مستخدمًا من القائمة لبدء محادثة حقيقية باستخدام Firebase.</p><div className="security-note">🔒 الرسائل مرتبطة بالمستخدمين.</div></div> : <>
          <header className="chat-header"><div className="chat-user"><button className="mobile-back" onClick={() => setMobileOpen(false)}><ArrowRight size={23}/></button><img src={activeChat.avatar} alt={activeChat.name}/><div><strong>{activeChat.name}</strong><small>متصل الآن</small></div></div><div className="chat-actions"><button onClick={() => alert("ميزة مكالمات الفيديو غير مفعلة حاليًا.")}><Video size={20}/></button><button onClick={() => alert("ميزة المكالمات غير مفعلة حاليًا.")}><Phone size={20}/></button><button><Search size={20}/></button><button><MoreVertical size={20}/></button></div></header>
          {error && <div className="floating-error">{error}<button onClick={() => setError("")}>×</button></div>}
          <section className="messages">{messages.length === 0 ? <div className="chat-notice">ابدأ المحادثة مع {activeChat.name}</div> : messages.map(m => { const mine = m.senderId === user.uid; return <div key={m.id} className={`message-row ${mine ? "mine" : "theirs"}`}><div className={`message ${mine ? "mine" : "theirs"}`}><div className="message-text">{m.text}</div><div className="message-meta"><span>{time(m.timestamp)}</span>{mine && <CheckCheck size={14}/>}</div></div></div>; })}<div ref={endRef}/></section>
          <form className="message-input-area" onSubmit={sendMessage}><button type="button" onClick={() => setNewMessage(v => `${v} 🙂`)}><Smile size={23}/></button><button type="button" className="attachment-button" onClick={() => alert("ميزة المرفقات غير مفعلة حاليًا.")}><Paperclip size={22}/></button><input value={newMessage} onChange={e => setNewMessage(e.target.value)} placeholder="اكتب رسالة..." maxLength={4000}/>{newMessage.trim() ? <button type="submit" className="send-button" disabled={sending}>{sending ? <Loader2 className="spin" size={20}/> : <Send size={20}/>}</button> : <button type="button" onClick={() => alert("ميزة الرسائل الصوتية غير مفعلة حاليًا.")}><Mic size={23}/></button>}</form>
        </>}
      </main>
    </div>
  );
}