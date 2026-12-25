// 1. Firebase project settings
//    If apiKey is "YOUR_API_KEY" the app runs in Demo mode (localStorage).
const firebaseConfig = {
  apiKey: "AIzaSyB_FEU3G3cSWy6IoSrWPs10ZX3yZ8bu3ow",
  authDomain: "real-time-chat-app-1becf.firebaseapp.com",
  databaseURL: "https://real-time-chat-app-1becf-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "real-time-chat-app-1becf",
  storageBucket: "real-time-chat-app-1becf.firebasestorage.app",
  messagingSenderId: "157381019696",
  appId: "1:157381019696:web:fd7267c4965e2a3f40c5f5"
};

const useFirebase = firebaseConfig.apiKey !== "YOUR_API_KEY";
const $ = (id) => document.getElementById(id);

// 2. Two "stores" with the same functions: Firebase and Demo
function firebaseStore() {
  firebase.initializeApp(firebaseConfig);
  const db = firebase.database();
  let ref = null;
  return {
    async login() {
      const result = await firebase.auth().signInAnonymously();
      return result.user.uid;
    },
    listen(room, callback, onError) {
      if (ref) ref.off();
      ref = db.ref("rooms/" + room).limitToLast(50);
      ref.on("value", (snap) => {
        const list = [];
        snap.forEach((child) => { list.push({ id: child.key, ...child.val() }); });
        callback(list);
      }, onError);
    },
    send: (room, msg) => db.ref("rooms/" + room).push(msg),
    remove: (room, id) => db.ref("rooms/" + room + "/" + id).remove(),
    feedback: async (data) => {
      await firebase.auth().signInAnonymously();
      await db.ref("feedback").push(data);
    }
  };
}

function demoStore() {
  const read = (key) => JSON.parse(localStorage.getItem(key) || "[]");
  const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  let current = null;
  let render = () => {};
  const refresh = () => render(read("chat_" + current).slice(-50));
  // "storage" fires when another tab changes the data
  window.addEventListener("storage", () => { if (current) refresh(); });
  return {
    async login() {
      let id = sessionStorage.getItem("uid");
      if (!id) {
        id = "u" + Math.random().toString(36).slice(2, 10);
        sessionStorage.setItem("uid", id);
      }
      return id;
    },
    listen(room, callback) { current = room; render = callback; refresh(); },
    async send(room, msg) {
      const id = Date.now() + "-" + Math.random().toString(36).slice(2, 6);
      write("chat_" + room, [...read("chat_" + room), { id, ...msg }]);
      refresh();
    },
    async remove(room, id) {
      write("chat_" + room, read("chat_" + room).filter((m) => m.id !== id));
      refresh();
    },
    async feedback(data) { write("feedback", [...read("feedback"), data]); }
  };
}

let store;
try {
  store = useFirebase ? firebaseStore() : demoStore();
  $("mode").textContent = useFirebase ? "Firebase mode" : "Demo mode";
} catch (error) {
  $("loginError").textContent = "Could not start Firebase: " + error.message;
}

let user = null;
let room = "general";

// 3. Show messages (textContent is used so typed HTML is never executed)
function showMessages(list) {
  const box = $("messages");
  box.innerHTML = "";
  list.forEach((m) => {
    const li = document.createElement("li");
    if (m.uid === user.uid) li.classList.add("own");

    const info = document.createElement("small");
    const time = new Date(m.time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    info.textContent = m.name + " • " + time;

    const text = document.createElement("span");
    text.textContent = m.text;
    li.append(info, text);

    if (m.uid === user.uid) {
      const del = document.createElement("button");
      del.className = "del";
      del.textContent = "Delete";
      del.onclick = () => store.remove(room, m.id).catch(showError);
      li.append(del);
    }
    box.append(li);
  });
  box.scrollTop = box.scrollHeight;
}

function showError(error) {
  $("chatError").textContent = "Error: " + error.message;
}

function openRoom(name) {
  room = name;
  $("chatError").textContent = "";
  $("messages").innerHTML = "";
  document.querySelectorAll(".room").forEach((b) => b.classList.toggle("active", b.dataset.room === name));
  $("roomTitle").textContent = "# " + name[0].toUpperCase() + name.slice(1);
  store.listen(name, showMessages, showError);
}

// 4. Events
$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("username").value.trim();
  if (name.length < 2) {
    $("loginError").textContent = "Name must have at least 2 characters.";
    return;
  }
  try {
    user = { name, uid: await store.login() };
    $("loginError").textContent = "";
    $("me").textContent = "You: " + name;
    $("login").classList.add("hidden");
    $("chat").classList.remove("hidden");
    openRoom(room);
  } catch (error) {
    $("loginError").textContent = "Login failed: " + error.message;
  }
});

$("messageForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = $("messageInput");
  const text = input.value.trim();
  if (!text) return;
  input.value = "";
  try {
    await store.send(room, { uid: user.uid, name: user.name, text, time: Date.now() });
    $("chatError").textContent = "";
  } catch (error) {
    input.value = text;
    showError(error);
  }
});

document.querySelectorAll(".room").forEach((b) => b.addEventListener("click", () => openRoom(b.dataset.room)));
$("leaveBtn").addEventListener("click", () => location.reload());

$("feedbackBtn").addEventListener("click", () => {
  $("feedbackStatus").textContent = "";
  $("feedbackDialog").showModal();
});
$("closeFeedback").addEventListener("click", () => $("feedbackDialog").close());
$("feedbackForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const comment = $("comment").value.trim();
  if (!comment) {
    $("feedbackStatus").textContent = "Please write a comment.";
    return;
  }
  try {
    await store.feedback({ rating: Number($("rating").value), comment, time: Date.now() });
    $("comment").value = "";
    $("feedbackStatus").textContent = "Thank you for your feedback!";
  } catch (error) {
    $("feedbackStatus").textContent = "Could not save: " + error.message;
  }
});
