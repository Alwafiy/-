import React, { useEffect, useState } from "react";
import { Send, User, MessageCircle } from "lucide-react";
import { collection, doc, onSnapshot, setDoc, addDoc, serverTimestamp, query, orderBy } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { auth, db, ensureAnonymousLogin } from "./firebase";

const APP_NAME = "واتس الوافي";
const avatar = (uid) => `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(uid)}`;
const makeChatId = (a, b) => [a, b].sort().join("_");

export default function App() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState(null);
  const [name, setName] = useState("");
  const [users, setUsers] = useState([]);
  const [active, setActive] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (current) => {
      try {
        if (current) {
          setUser(current);
          setReady(true);
        } else {
          const logged = await ensureAnonymousLogin();
          setUser(logged);
          setReady(true);
        }
      } catch (err) {
        console.error(err);
        setError("تعذر الاتصال بـ Firebase. تأكد من إعداد متغيرات Firebase في Netlify.");
        setReady(true);
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!user) return;
    return onSnapshot(doc(db, "users", user.uid), (snap) => {
      setProfile(snap.exists() ? snap.data() : null);
    }, (err) => {
      console.error(err);
      setError("تعذر قراءة ملف المستخدم من Firestore.");
    });
  }, [user]);

  useEffect(() => {
    if (!user || !profile) return;
    return onSnapshot(collection(db, "users"), (snap) => {
      setUsers(snap.docs.map((d) => d.data()).filter((u) => u.uid !== user.uid));
    }, (err) => {
      console.error(err);
      setError("تعذر تحميل المستخدمين. تحقق من قواعد Firestore.");
    });
  }, [user, profile]);

  useEffect(() => {
    if (!user || !active) return;
    const ref = collection(db, "chats", makeChatId(user.uid, active.uid), "messages");
    return onSnapshot(query(ref, orderBy("timestamp", "asc")), (snap) => {
      setMessages(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    }, (err) => {
      console.error(err);
      setError("تعذر تحميل الرسائل. تحقق من قواعد Firestore.");
    });
  }, [user, active]);

  async function createProfile(e) {
    e.preventDefault();
    const clean = name.trim();
    if (!user || clean.length < 2) return;
    try {
      const data = { uid: user.uid, name: clean, avatar: avatar(user.uid), lastSeen: serverTimestamp() };
      await setDoc(doc(db, "users", user.uid), data);
      setProfile({ ...data, lastSeen: null });
      setError("");
    } catch (err) {
      console.error(err);
      setError("تعذر إنشاء الحساب. تحقق من قواعد Firestore.");
    }
  }

  async function sendMessage(e) {
    e.preventDefault();
    const clean = text.trim();
    if (!clean || !user || !active) return;
    setText("");
    try {
      await addDoc(collection(db, "chats", makeChatId(user.uid, active.uid), "messages"), {
        text: clean,
        senderId: user.uid,
        receiverId: active.uid,
        timestamp: serverTimestamp(),
      });
    } catch (err) {
      console.error(err);
      setText(clean);
      setError("تعذر إرسال الرسالة.");
    }
  }

  if (!ready) return <div className="loading-screen" dir="rtl"><h2>جاري تشغيل {APP_NAME}...</h2></div>;

  if (!profile) return (
    <div className="profile-screen" dir="rtl">
      <div className="profile-card">
        <div className="profile-logo"><MessageCircle size={42} /></div>
        <h1>مرحبًا بك في {APP_NAME}</h1>
        <p>اكتب اسمك للبدء.</p>
        {error && <div className="error-box">{error}</div>}
        <form onSubmit={createProfile}>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="اسمك" maxLength={40} required />
          <button type="submit">دخول</button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="simple-app" dir="rtl">
      <aside className="users-panel">
        <div className="app-title"><MessageCircle size={28} /> <strong>{APP_NAME}</strong></div>
        <div className="current-user"><img src={profile.avatar} alt="" /><div><b>{profile.name}</b><small>متصل الآن</small></div></div>
        <h3>المستخدمون</h3>
        {users.length === 0 ? <div className="empty-state"><User size={40}/><p>لا يوجد مستخدمون آخرون بعد.</p></div> : users.map((u) => (
          <button key={u.uid} className={`user-item ${active?.uid === u.uid ? "selected" : ""}`} onClick={() => setActive(u)}>
            <img src={u.avatar || avatar(u.uid)} alt="" /><div><b>{u.name}</b><small>متصل</small></div>
          </button>
        ))}
      </aside>

      <main className="chat-panel">
        {!active ? <div className="welcome"><MessageCircle size={80}/><h1>{APP_NAME}</h1><p>اختر مستخدمًا من القائمة لبدء المحادثة.</p>{error && <div className="error-box">{error}</div>}</div> : <>
          <header className="chat-title"><img src={active.avatar || avatar(active.uid)} alt=""/><div><b>{active.name}</b><small>متصل الآن</small></div></header>
          <section className="messages-list">
            {messages.map((m) => <div key={m.id} className={`message-bubble ${m.senderId === user.uid ? "mine" : "other"}`}>{m.text}</div>)}
          </section>
          <form className="send-form" onSubmit={sendMessage}><input value={text} onChange={(e) => setText(e.target.value)} placeholder="اكتب رسالة..." maxLength={4000}/><button type="submit"><Send size={20}/></button></form>
        </>}
      </main>
    </div>
  );
}
