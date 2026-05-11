import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Paperclip, X, ArrowLeft, Plus, Send, File as FileIcon, Download, ArrowRight, User as UserIcon, BadgeCheck, Ban, Trash2, LogOut, Image as ImageIcon, Search, MessageSquare, Users, Reply } from 'lucide-react';
import Markdown from 'react-markdown';
import { GoogleGenAI } from '@google/genai';

type User = {
  id: string;
  username: string;
  passwordHash: string;
  displayName?: string;
  avatar?: string;
  isOwner?: boolean;
  isVerified?: boolean;
  isBanned?: boolean;
  birthday?: string;
  phoneNumber?: string;
  countryCode?: string;
  address?: string;
  favoriteSong?: string;
};

type Attachment = { id: string; name: string; type: string; url: string };
type Post = { id: string; text: string; ts: number; authorId: string; attachments?: Attachment[]; isAnonymous?: boolean; replyToId?: string };
type Thread = { id: string; title: string; authorId: string; posts: Post[]; ts: number; isDM?: boolean; participants?: string[]; isAnonymous?: boolean; isGroup?: boolean; groupAvatar?: string; groupLink?: string };


const genId = () => crypto.randomUUID().split('-')[0].toUpperCase().slice(0, 8);

const formatTime = (ts: number) => {
  return new Intl.DateTimeFormat('en-US', {
    hour: '2-digit', minute: '2-digit', month: 'short', day: 'numeric'
  }).format(new Date(ts));
};

const DEFAULT_OWNER: User = {
  id: 'owner-1',
  username: 'crollow',
  passwordHash: 'qwerty',
  isOwner: true,
  isVerified: true,
};

export default function App() {
  // --- State ---
  const [users, setUsers] = useState<User[]>(() => {
    try {
      const saved = localStorage.getItem('void_users');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return [DEFAULT_OWNER];
  });
  
  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    try {
      const savedId = localStorage.getItem('void_current_user_id');
      if (savedId) {
        const savedUsers = localStorage.getItem('void_users');
        if (savedUsers) {
           const parsedUsers = JSON.parse(savedUsers);
           const found = parsedUsers.find((u: User) => u.id === savedId);
           if (found) return found;
        }
      }
      
      const savedLegacy = localStorage.getItem('void_current_user');
      if (savedLegacy) return JSON.parse(savedLegacy);
    } catch (e) {}
    return null;
  });

  const [threads, setThreads] = useState<Thread[]>(() => {
    try {
      const saved = localStorage.getItem('void_data_v3');
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });

  const [activeId, setActiveId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newPost, setNewPost] = useState('');
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isCreatingAnon, setIsCreatingAnon] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [viewProfileId, setViewProfileId] = useState<string | null>(null);
  const [profileEditMode, setProfileEditMode] = useState(false);
  const [profileDraft, setProfileDraft] = useState<Partial<User>>({});

  // Group State
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);
  const [newGroupTitle, setNewGroupTitle] = useState('');
  const [newGroupParticipants, setNewGroupParticipants] = useState<string[]>([]);
  const [newGroupAvatar, setNewGroupAvatar] = useState<string | null>(null);

  // Search & DM State
  const [searchQuery, setSearchQuery] = useState('');
  const [feedType, setFeedType] = useState<'global' | 'dms' | 'admin'>('global');
  const [prank, setPrank] = useState<string | null>(null);

  useEffect(() => {
    const interval = setInterval(() => {
        setPrank(localStorage.getItem('void_global_prank'));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Auth State
  const [isLogin, setIsLogin] = useState(true);
  const [authUsername, setAuthUsername] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [regAvatar, setRegAvatar] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // --- Effects ---
  useEffect(() => {
    try {
      localStorage.setItem('void_users', JSON.stringify(users));
    } catch (e) {
      console.error('Failed to save users', e);
    }
  }, [users]);

  useEffect(() => {
    if (currentUser) {
      try {
        localStorage.setItem('void_current_user_id', currentUser.id);
        localStorage.removeItem('void_current_user'); // remove legacy
        // Update current user if their profile changed (e.g. banned/verified by another session, though local)
        const updated = users.find(u => u.id === currentUser.id);
        if (updated && JSON.stringify(updated) !== JSON.stringify(currentUser)) {
          setCurrentUser(updated);
        }
      } catch (e) {
        console.error('Failed to save current user id', e);
      }
    } else {
      localStorage.removeItem('void_current_user_id');
      localStorage.removeItem('void_current_user');
    }
  }, [currentUser, users]);

  useEffect(() => {
    try {
      localStorage.setItem('void_data_v3', JSON.stringify(threads));
    } catch (e) {
      if (e instanceof DOMException && e.name === 'QuotaExceededError') {
        alert('Storage limit reached. Please delete some threads or large files.');
      }
    }
  }, [threads]);

  useEffect(() => {
    if (activeId) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeId, threads]);

  // Handle invitation link
  useEffect(() => {
    if (currentUser && window.location.search.includes('join=')) {
      const params = new URLSearchParams(window.location.search);
      const joinLink = params.get('join');
      if (joinLink) {
        const groupIndex = threads.findIndex(t => t.groupLink === joinLink);
        if (groupIndex !== -1) {
          const group = threads[groupIndex];
          if (!group.participants?.includes(currentUser.id)) {
            setThreads(prev => prev.map(t => 
              t.id === group.id && t.participants ? { ...t, participants: [...t.participants, currentUser.id] } : t
            ));
          }
          setFeedType('dms');
          setActiveId(group.id);
          window.history.replaceState({}, '', window.location.pathname);
        } else {
          // If group is not found on first render, it might be that threads are not loaded properly yet,
          // but threads is initialized from localStorage so it should be there.
          alert('Group not found or invalid link.');
          window.history.replaceState({}, '', window.location.pathname);
        }
      }
    }
  }, [currentUser, threads.length]);

  // --- Auth Logic ---
  const handleAuth = (e: React.FormEvent) => {
    e.preventDefault();
    const username = authUsername.trim().toLowerCase();
    
    if (isLogin) {
      const user = users.find(u => u.username.toLowerCase() === username && u.passwordHash === authPassword);
      if (!user) {
        alert('Invalid username or password');
        return;
      }
      if (user.isBanned) {
        alert('You are banned from the Void.');
        return;
      }
      setCurrentUser(user);
    } else {
      if (users.some(u => u.username.toLowerCase() === username)) {
        alert('Username already exists');
        return;
      }
      if (username.length < 3) {
        alert('Username must be at least 3 characters');
        return;
      }
      const newUser: User = {
        id: genId(),
        username: authUsername.trim(),
        passwordHash: authPassword,
        avatar: regAvatar || undefined,
      };
      setUsers([...users, newUser]);
      setCurrentUser(newUser);
    }
    setAuthUsername('');
    setAuthPassword('');
    setRegAvatar(null);
  };

  const handleAvatarSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 500 * 1024) {
      alert('Avatar is too large. Max size is 500KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => setRegAvatar(event.target?.result as string);
    reader.readAsDataURL(file);
  };

  const logout = () => {
    setCurrentUser(null);
    setViewProfileId(null);
  };

  // --- App Logic ---
  const activeThread = threads.find(t => t.id === activeId);

  const createThread = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !currentUser) return;
    const newThread: Thread = { 
      id: genId(), 
      title: newTitle.trim(), 
      authorId: currentUser.id,
      posts: [], 
      ts: Date.now(),
      isAnonymous: isCreatingAnon
    };
    setThreads([newThread, ...threads]);
    setNewTitle('');
    setIsCreating(false);
    setIsCreatingAnon(false);
    setActiveId(newThread.id);
  };

  const createGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupTitle.trim() || !currentUser) return;
    const newThread: Thread = {
      id: genId(),
      title: newGroupTitle.trim(),
      authorId: currentUser.id,
      posts: [],
      ts: Date.now(),
      isDM: true,
      isGroup: true,
      groupAvatar: newGroupAvatar || undefined,
      groupLink: genId(),
      participants: [currentUser.id, ...newGroupParticipants],
    };
    setThreads([newThread, ...threads]);
    setIsCreatingGroup(false);
    setNewGroupTitle('');
    setNewGroupParticipants([]);
    setNewGroupAvatar(null);
    setActiveId(newThread.id);
  };

  const leaveGroup = (threadId: string) => {
    if (!currentUser) return;
    setThreads(threads.map(t => {
      if (t.id === threadId && t.isGroup && t.participants) {
        return { ...t, participants: t.participants.filter(p => p !== currentUser.id) };
      }
      return t;
    }));
    if (activeId === threadId) setActiveId(null);
  };

  const promptAddUserToGroup = (threadId: string) => {
    const username = prompt("Enter username to add:");
    if (!username) return;
    const userToAdd = users.find(u => u.username.toLowerCase() === username.toLowerCase());
    if (!userToAdd) {
      alert("User not found.");
      return;
    }
    setThreads(threads.map(t => {
      if (t.id === threadId && t.isGroup) {
        if (t.participants?.includes(userToAdd.id)) {
           alert("User already in group.");
           return t;
        }
        return { ...t, participants: [...(t.participants || []), userToAdd.id] };
      }
      return t;
    }));
  };

  const copyGroupLink = (link?: string) => {
    if(!link) return;
    navigator.clipboard.writeText(window.location.origin + '?join=' + link);
    alert('Invite link copied to clipboard!');
  };

  const addPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!newPost.trim() && attachments.length === 0) || !activeId || !currentUser) return;
    
    const submittedText = newPost.trim();
    const isAiPrompt = submittedText.toLowerCase().startsWith('@void ');
    const postContent = submittedText;
    const postAttachments = attachments;
    const threadId = activeId;
    const currentReplyId = replyingToId;

    setThreads(prev => prev.map(t => 
      t.id === threadId 
        ? { ...t, posts: [...t.posts, { id: genId(), text: postContent, ts: Date.now(), authorId: currentUser.id, attachments: postAttachments, isAnonymous: isCreatingAnon, replyToId: currentReplyId }] } 
        : t
    ));
    setNewPost('');
    setAttachments([]);
    setReplyingToId(null);

    if (isAiPrompt) {
       const userPrompt = submittedText.substring(6).trim();
       if (userPrompt) {
         try {
           const aiPostId = genId();
           setThreads(prev => prev.map(t => 
              t.id === threadId 
                ? { ...t, posts: [...t.posts, { id: aiPostId, text: 'Thinking...', ts: Date.now(), authorId: 'void-ai', replyToId: currentReplyId }] } 
                : t
            ));
            
           // Using previously imported GoogleGenAI
           const apiKey = import.meta.env.VITE_GEMINI_API_KEY || (import.meta as any).env?.GEMINI_API_KEY || (window as any).process?.env?.GEMINI_API_KEY || '';
           const ai = new GoogleGenAI({ apiKey });
           
           const response = await ai.models.generateContent({
             model: 'gemini-2.5-flash',
             contents: `You are the Void AI inside a social network app. Respond to this query playfully and jokingly: ${userPrompt}`,
           });
           
           const answer = response.text || 'Error in the void.';
           setThreads(prev => prev.map(t => 
              t.id === threadId 
                ? { ...t, posts: t.posts.map(p => p.id === aiPostId ? { ...p, text: answer } : p) } 
                : t
            ));
         } catch (e) {
           console.error("Gemini Error", e);
         }
       }
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    files.forEach((file: File) => {
      if (file.size > 2 * 1024 * 1024) {
        alert(`File ${file.name} is too large. Max size is 2MB.`);
        return;
      }
      const reader = new FileReader();
      reader.onload = (event) => {
        setAttachments(prev => [...prev, {
          id: genId(), name: file.name, type: file.type, url: event.target?.result as string
        }]);
      };
      reader.readAsDataURL(file);
    });
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeAttachment = (id: string) => setAttachments(prev => prev.filter(a => a.id !== id));

  const saveProfile = () => {
    if (!currentUser) return;
    const updatedUser = { ...currentUser, ...profileDraft };
    setUsers(users.map(u => u.id === currentUser.id ? updatedUser : u));
    setCurrentUser(updatedUser);
    setProfileEditMode(false);
  };

  // --- Admin Logic ---
  const deletePost = (threadId: string, postId: string) => {
    setThreads(threads.map(t => 
      t.id === threadId ? { ...t, posts: t.posts.filter(p => p.id !== postId) } : t
    ));
  };

  const deleteThread = (threadId: string) => {
    setThreads(threads.filter(t => t.id !== threadId));
    if (activeId === threadId) setActiveId(null);
  };

  const [editingThreadId, setEditingThreadId] = useState<string | null>(null);
  const [editThreadTempTitle, setEditThreadTempTitle] = useState('');

  const saveThreadTitle = (threadId: string) => {
    if (editThreadTempTitle && editThreadTempTitle.trim()) {
      setThreads(threads.map(t => t.id === threadId ? { ...t, title: editThreadTempTitle.trim() } : t));
    }
    setEditingThreadId(null);
  };

  const toggleBan = (userId: string) => {
    setUsers(users.map(u => u.id === userId ? { ...u, isBanned: !u.isBanned } : u));
  };

  const toggleVerify = (userId: string) => {
    setUsers(users.map(u => u.id === userId ? { ...u, isVerified: !u.isVerified } : u));
  };

  const getUser = (id: string) => {
    if (id === 'void-ai') return { id: 'void-ai', username: 'void', displayName: 'Void AI', isVerified: true, passwordHash: '0' } as User;
    return users.find(u => u.id === id);
  };

  const startDM = (userId: string) => {
    if (!currentUser) return;
    const existing = threads.find(t => t.isDM && t.participants?.includes(currentUser.id) && t.participants?.includes(userId));
    if (existing) {
      setActiveId(existing.id);
    } else {
      const newDM: Thread = {
        id: genId(),
        title: 'DM',
        authorId: currentUser.id,
        posts: [],
        ts: Date.now(),
        isDM: true,
        participants: [currentUser.id, userId]
      };
      setThreads([newDM, ...threads]);
      setActiveId(newDM.id);
    }
    setViewProfileId(null);
    setSearchQuery('');
  };

  // --- Render Auth ---
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-[#050505] text-[#EDEDED] font-sans flex items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md bg-[#0A0A0A] border border-white/10 p-8 rounded-3xl shadow-2xl"
        >
          <h1 className="text-3xl font-mono font-bold tracking-widest text-center mb-8">VOID</h1>
          
          <div className="flex gap-4 mb-8">
            <button onClick={() => setIsLogin(true)} className={`flex-1 pb-2 font-mono text-sm uppercase tracking-wider border-b-2 transition-colors ${isLogin ? 'border-white text-white' : 'border-transparent text-neutral-600 hover:text-neutral-400'}`}>Login</button>
            <button onClick={() => setIsLogin(false)} className={`flex-1 pb-2 font-mono text-sm uppercase tracking-wider border-b-2 transition-colors ${!isLogin ? 'border-white text-white' : 'border-transparent text-neutral-600 hover:text-neutral-400'}`}>Register</button>
          </div>

          <form onSubmit={handleAuth} className="flex flex-col gap-5">
            {!isLogin && (
              <div className="flex flex-col items-center gap-3 mb-2">
                <div 
                  onClick={() => avatarInputRef.current?.click()}
                  className="w-24 h-24 rounded-full border-2 border-dashed border-white/20 flex items-center justify-center cursor-pointer hover:border-white/50 transition-colors overflow-hidden relative group"
                >
                  {regAvatar ? (
                    <img src={regAvatar} alt="Avatar" className="w-full h-full object-cover" />
                  ) : (
                    <UserIcon size={32} className="text-neutral-600 group-hover:text-neutral-400 transition-colors" />
                  )}
                  <div className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <ImageIcon size={20} className="text-white" />
                  </div>
                </div>
                <span className="text-xs font-mono text-neutral-500">Upload Avatar (Optional)</span>
                <input type="file" accept="image/*" ref={avatarInputRef} onChange={handleAvatarSelect} className="hidden" />
              </div>
            )}
            
            <div className="flex flex-col gap-1">
              <label className="text-xs font-mono text-neutral-500 uppercase">Username</label>
              <input required value={authUsername} onChange={e => setAuthUsername(e.target.value)} className="bg-white/5 border border-white/10 rounded-xl p-3 outline-none focus:border-white/30 transition-colors" />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-mono text-neutral-500 uppercase">Password</label>
              <input required type="password" value={authPassword} onChange={e => setAuthPassword(e.target.value)} className="bg-white/5 border border-white/10 rounded-xl p-3 outline-none focus:border-white/30 transition-colors" />
            </div>
            
            <button type="submit" className="mt-4 bg-white text-black font-medium py-3 rounded-xl hover:bg-neutral-200 transition-colors flex justify-center items-center gap-2">
              {isLogin ? 'Enter Void' : 'Initialize Identity'} <ArrowRight size={18} />
            </button>
          </form>
        </motion.div>
      </div>
    );
  }

  if (currentUser.isBanned) {
    return (
      <div className="min-h-screen bg-[#050505] text-red-500 font-mono flex flex-col items-center justify-center p-4">
        <Ban size={48} className="mb-4" />
        <h1 className="text-2xl mb-2">ACCESS DENIED</h1>
        <p className="text-neutral-500 mb-8">Your identity has been banished from the Void.</p>
        <button onClick={logout} className="text-white border border-white/20 px-6 py-2 rounded-full hover:bg-white/10 transition-colors">Logout</button>
      </div>
    );
  }

  // --- Render Main App ---
  let prankClasses = '';
  if (prank === 'spin') prankClasses = 'animate-[spin_4s_linear_infinite]';
  if (prank === 'shake') prankClasses = 'animate-[bounce_0.5s_infinite]';

  return (
    <div className={`min-h-screen bg-[#050505] text-[#EDEDED] font-sans flex flex-col selection:bg-white selection:text-black overflow-hidden ${prankClasses}`}>
      
      {prank === 'poop' && (
        <div className="fixed inset-0 pointer-events-none z-[9999] overflow-hidden">
           {Array.from({ length: 30 }).map((_, i) => (
               <motion.div 
                   key={i}
                   initial={{ y: -50, x: Math.random() * window.innerWidth, rotate: 0 }}
                   animate={{ y: window.innerHeight + 50, x: Math.random() * window.innerWidth + (Math.random() < 0.5 ? -100 : 100), rotate: 360 }}
                   transition={{ duration: 2 + Math.random() * 3, ease: 'linear', repeat: Infinity, delay: Math.random() * 2 }}
                   className="absolute text-4xl"
               >
                   💩
               </motion.div>
           ))}
        </div>
      )}

      {/* Profile Modal */}
      <AnimatePresence>
        {viewProfileId && (
          <motion.div 
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setViewProfileId(null)}
          >
            <motion.div 
              initial={{ scale: 0.95, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 20 }}
              onClick={e => e.stopPropagation()}
              className={`w-full ${profileEditMode ? 'max-w-2xl' : 'max-w-sm'} bg-[#0A0A0A] border border-white/10 rounded-3xl p-6 flex flex-col items-center relative overflow-hidden transition-all duration-300 ease-[cubic-bezier(0.23,1,0.32,1)]`}
            >
              <button onClick={() => { setViewProfileId(null); setProfileEditMode(false); }} className="absolute top-4 right-4 p-2 text-neutral-500 hover:text-white transition-colors z-10"><X size={20} /></button>
              
              {(() => {
                const pUser = getUser(viewProfileId);
                if (!pUser) return <div className="text-neutral-500">User not found</div>;
                
                return (
                  <>
                    <div className="w-24 h-24 rounded-full overflow-hidden border-2 border-white/10 mb-4 bg-neutral-900 flex items-center justify-center relative group">
                      {pUser.avatar ? <img src={pUser.avatar} alt={pUser.username} className="w-full h-full object-cover" /> : <UserIcon size={40} className="text-neutral-600" />}
                      {pUser.id === currentUser.id && (
                        <>
                          <div 
                            onClick={() => avatarInputRef.current?.click()}
                            className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                          >
                            <ImageIcon size={24} className="text-white" />
                          </div>
                          <input 
                            type="file" 
                            accept="image/*" 
                            ref={avatarInputRef} 
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              if (file.size > 500 * 1024) {
                                alert('Avatar is too large. Max size is 500KB.');
                                return;
                              }
                              const reader = new FileReader();
                              reader.onload = (event) => {
                                const newAvatar = event.target?.result as string;
                                setUsers(users.map(u => u.id === pUser.id ? { ...u, avatar: newAvatar } : u));
                                setCurrentUser({ ...currentUser, avatar: newAvatar });
                              };
                              reader.readAsDataURL(file);
                            }} 
                            className="hidden" 
                          />
                        </>
                      )}
                    </div>
                    
                    {!profileEditMode ? (
                      <div className="w-full flex flex-col items-center">
                        <div className="flex items-center gap-2 mb-1">
                          <h2 className="text-2xl font-bold line-clamp-1">{pUser.displayName || pUser.username}</h2>
                          {pUser.isOwner && <BadgeCheck size={24} className="text-green-500 shrink-0" />}
                          {!pUser.isOwner && pUser.isVerified && <BadgeCheck size={20} className="text-blue-500 shrink-0" />}
                        </div>
                        <div className="font-mono text-sm text-neutral-500 mb-2">@{pUser.username}</div>
                        <div className="font-mono text-xs text-neutral-600 mb-6 border border-white/5 bg-white/5 px-2 py-1 rounded-md">ID: {pUser.id.toUpperCase()}</div>

                        {pUser.favoriteSong && (
                          <div className="w-full bg-white/5 border border-white/10 rounded-xl p-3 flex items-center gap-3 mb-6">
                             <div className="w-8 h-8 rounded-full bg-blue-500/20 flex items-center justify-center shrink-0">
                               <FileIcon size={14} className="text-blue-400" />
                             </div>
                             <div className="flex-1 min-w-0">
                               <div className="text-xs text-neutral-400 font-mono uppercase mb-0.5">Favorite Track</div>
                               <span className="text-sm font-medium truncate block">{typeof pUser.favoriteSong === 'string' ? pUser.favoriteSong : (pUser.favoriteSong as any).name || ''}</span>
                             </div>
                          </div>
                        )}

                        <div className="w-full flex flex-col gap-3 mb-6">
                          {pUser.birthday && (
                            <div className="flex items-center justify-between text-sm">
                              <span className="text-neutral-500 font-mono">DOB</span>
                              <span>{pUser.birthday}</span>
                            </div>
                          )}
                          {pUser.phoneNumber && (
                            <div className="flex items-center justify-between text-sm">
                              <span className="text-neutral-500 font-mono">PHONE</span>
                              <span>{pUser.countryCode} {pUser.phoneNumber}</span>
                            </div>
                          )}
                          {pUser.address && (
                            <div className="flex items-center justify-between text-sm">
                              <span className="text-neutral-500 font-mono">LOC</span>
                              <span className="truncate max-w-[200px]">{pUser.address}</span>
                            </div>
                          )}
                        </div>

                        {/* Add Edit button for current user */}
                        {pUser.id === currentUser.id && (
                          <button 
                            onClick={() => {
                              setProfileDraft(pUser);
                              setProfileEditMode(true);
                            }}
                            className="w-full py-2.5 rounded-xl border border-white/20 text-white hover:bg-white/10 transition-colors mb-4 font-medium"
                          >
                            Edit Identity
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-6 overflow-y-auto max-h-[60vh] profile-edit-scroll pb-2">
                        <div className="col-span-1 sm:col-span-2 border-b border-white/10 pb-4 mb-2">
                           <h3 className="text-lg font-medium">Edit Identity</h3>
                           <p className="text-sm text-neutral-500 font-mono mt-1">Configure your public data</p>
                        </div>
                        
                        <div className="flex flex-col gap-1.5">
                           <label className="text-xs font-mono text-neutral-500 uppercase tracking-wider">Display Name</label>
                           <input value={profileDraft.displayName || ''} onChange={e => setProfileDraft({...profileDraft, displayName: e.target.value})} className="bg-[#050505] border border-white/10 rounded-xl p-3 text-sm outline-none focus:border-white/30 transition-colors" placeholder="Enter name..." />
                        </div>
                        
                        <div className="flex flex-col gap-1.5">
                           <label className="text-xs font-mono text-neutral-500 uppercase tracking-wider">Birthday</label>
                           <input type="date" value={profileDraft.birthday || ''} onChange={e => setProfileDraft({...profileDraft, birthday: e.target.value})} className="bg-[#050505] border border-white/10 rounded-xl p-3 text-sm outline-none focus:border-white/30 transition-colors appearance-none [&::-webkit-calendar-picker-indicator]:invert" />
                        </div>
                        
                        <div className="flex flex-col gap-1.5 col-span-1 sm:col-span-2">
                           <label className="text-xs font-mono text-neutral-500 uppercase tracking-wider">Phone Number</label>
                           <div className="flex items-center bg-[#050505] border border-white/10 rounded-xl focus-within:border-white/30 transition-colors overflow-hidden">
                             <div className="relative border-r border-white/10">
                               <select value={profileDraft.countryCode || '+1'} onChange={e => setProfileDraft({...profileDraft, countryCode: e.target.value})} className="bg-transparent text-sm outline-none appearance-none py-3 pl-3 pr-8 cursor-pointer z-10 relative">
                                 <option value="+1" className="bg-[#0A0A0A]">🇺🇸 +1</option>
                                 <option value="+44" className="bg-[#0A0A0A]">🇬🇧 +44</option>
                                 <option value="+7" className="bg-[#0A0A0A]">🇷🇺 +7</option>
                                 <option value="+49" className="bg-[#0A0A0A]">🇩🇪 +49</option>
                                 <option value="+33" className="bg-[#0A0A0A]">🇫🇷 +33</option>
                                 <option value="+81" className="bg-[#0A0A0A]">🇯🇵 +81</option>
                                 <option value="+86" className="bg-[#0A0A0A]">🇨🇳 +86</option>
                                 <option value="+91" className="bg-[#0A0A0A]">🇮🇳 +91</option>
                                 <option value="+55" className="bg-[#0A0A0A]">🇧🇷 +55</option>
                                 <option value="+61" className="bg-[#0A0A0A]">🇦🇺 +61</option>
                               </select>
                               <div className="absolute right-3 top-[15px] pointer-events-none text-neutral-500 z-0">
                                 <svg width="10" height="6" viewBox="0 0 10 6" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M1 1L5 5L9 1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
                               </div>
                             </div>
                             <input type="tel" value={profileDraft.phoneNumber || ''} onChange={e => setProfileDraft({...profileDraft, phoneNumber: e.target.value})} className="bg-transparent p-3 text-sm outline-none flex-1 w-full" placeholder="(555) 000-0000" />
                           </div>
                        </div>
                        
                        <div className="flex flex-col gap-1.5">
                           <label className="text-xs font-mono text-neutral-500 uppercase tracking-wider">Location</label>
                           <input value={profileDraft.address || ''} onChange={e => setProfileDraft({...profileDraft, address: e.target.value})} className="bg-[#050505] border border-white/10 rounded-xl p-3 text-sm outline-none focus:border-white/30 transition-colors" placeholder="City, Country" />
                        </div>
                        
                        <div className="col-span-1 sm:col-span-2 flex flex-col gap-1.5">
                           <label className="text-xs font-mono text-neutral-500 uppercase tracking-wider">Favorite Track</label>
                           <input 
                             value={typeof profileDraft.favoriteSong === 'string' ? profileDraft.favoriteSong : ((profileDraft.favoriteSong as any)?.name || '')} 
                             onChange={e => setProfileDraft({...profileDraft, favoriteSong: e.target.value})} 
                             placeholder="Song title..."
                             className="bg-[#050505] border border-white/10 rounded-xl p-3 text-sm outline-none focus:border-white/30 transition-colors w-full" 
                           />
                        </div>

                        <div className="col-span-1 sm:col-span-2 flex gap-3 mt-4">
                          <button onClick={() => setProfileEditMode(false)} className="flex-1 py-3 rounded-xl border border-white/20 text-white hover:bg-white/10 transition-colors font-medium">Cancel</button>
                          <button onClick={saveProfile} className="flex-[2] py-3 rounded-xl bg-white text-black hover:bg-neutral-200 transition-colors font-medium shadow-md">Save Changes</button>
                        </div>
                      </div>
                    )}

                      {/* Message Control */}
                    {currentUser && pUser.id !== currentUser.id && (
                      <button 
                        onClick={() => startDM(pUser.id)}
                        className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-white/20 text-white hover:bg-white/10 transition-colors mb-4"
                      >
                        <MessageSquare size={18} /> Send Message
                      </button>
                    )}

                    {/* Admin Controls */}
                    {currentUser.isOwner && pUser.id !== currentUser.id && (
                      <div className="w-full flex flex-col gap-2 pt-4 border-t border-white/10">
                        <span className="text-xs font-mono text-neutral-500 mb-2 uppercase">Admin Controls</span>
                        <button 
                          onClick={() => toggleVerify(pUser.id)}
                          className={`flex items-center justify-center gap-2 py-2 rounded-xl border transition-colors ${pUser.isVerified ? 'border-blue-500/50 text-blue-400 hover:bg-blue-500/10' : 'border-white/10 hover:bg-white/5'}`}
                        >
                          <BadgeCheck size={16} /> {pUser.isVerified ? 'Remove Verification' : 'Verify User'}
                        </button>
                        <button 
                          onClick={() => toggleBan(pUser.id)}
                          className={`flex items-center justify-center gap-2 py-2 rounded-xl border transition-colors ${pUser.isBanned ? 'border-red-500/50 text-red-400 hover:bg-red-500/10' : 'border-red-500/20 text-red-500 hover:bg-red-500/10'}`}
                        >
                          <Ban size={16} /> {pUser.isBanned ? 'Unban User' : 'Ban User'}
                        </button>
                      </div>
                    )}

                    {/* Self Controls */}
                    {pUser.id === currentUser.id && !profileEditMode && (
                      <button onClick={logout} className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-red-500/20 text-red-500 hover:bg-red-500/10 transition-colors">
                        <LogOut size={18} /> Logout
                      </button>
                    )}
                  </>
                );
              })()}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <header className="sticky top-0 z-20 backdrop-blur-xl bg-[#050505]/80 border-b border-white/10">
        <div className="max-w-4xl mx-auto px-4 h-16 flex justify-between items-center relative">
          <div className="flex items-center gap-4">
            <AnimatePresence mode="popLayout">
              {activeId && (
                <motion.button
                  type="button"
                  initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }}
                  onClick={() => setActiveId(null)}
                  className="p-2 -ml-2 hover:bg-white/10 rounded-full transition-colors"
                >
                  <ArrowLeft size={20} />
                </motion.button>
              )}
            </AnimatePresence>
            <h1 className="font-mono font-medium tracking-widest text-lg hidden sm:block">
              VOID
            </h1>
          </div>

          <div className="flex-1 max-w-md mx-4 relative">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
              <input 
                type="text" 
                placeholder="Search users..." 
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-full pl-10 pr-4 py-2 outline-none focus:bg-white/10 focus:border-white/20 transition-colors text-sm"
              />
            </div>
            {searchQuery && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-[#0A0A0A] border border-white/10 rounded-2xl shadow-xl overflow-hidden z-50">
                {users.filter(u => u.username.toLowerCase().includes(searchQuery.toLowerCase())).length > 0 ? (
                  users.filter(u => u.username.toLowerCase().includes(searchQuery.toLowerCase())).slice(0, 5).map(u => (
                    <div 
                      key={u.id} 
                      onClick={() => { setViewProfileId(u.id); setSearchQuery(''); }}
                      className="flex items-center gap-3 p-3 hover:bg-white/5 cursor-pointer transition-colors"
                    >
                      <div className="w-8 h-8 rounded-full bg-neutral-800 overflow-hidden shrink-0">
                        {u.avatar ? <img src={u.avatar} className="w-full h-full object-cover"/> : <UserIcon size={16} className="text-neutral-500 m-auto mt-2" />}
                      </div>
                      <span className="font-medium text-sm">{u.username}</span>
                    </div>
                  ))
                ) : (
                  <div className="p-4 text-center text-sm text-neutral-500">No users found</div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-4">
            <AnimatePresence mode="popLayout">
              {isCreating && (
                <motion.button
                  initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}
                  onClick={() => setIsCreating(false)}
                  className="p-2 hover:bg-white/10 rounded-full transition-colors"
                >
                  <X size={20} />
                </motion.button>
              )}
            </AnimatePresence>
            
            <div 
              onClick={() => setViewProfileId(currentUser.id)}
              className="w-10 h-10 rounded-full overflow-hidden border border-white/20 cursor-pointer hover:border-white/50 transition-colors bg-neutral-900 flex items-center justify-center shrink-0"
            >
              {currentUser.avatar ? <img src={currentUser.avatar} alt="Me" className="w-full h-full object-cover" /> : <UserIcon size={20} className="text-neutral-500" />}
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto p-4 flex flex-col relative">
        <AnimatePresence mode="wait">
          {/* Thread List */}
          {!activeId && !isCreating && !isCreatingGroup && (
            <motion.div key="list" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="flex flex-col gap-4">
              
              <div className="flex items-center gap-2 mb-2">
                <button 
                  type="button"
                  onClick={() => setFeedType('global')}
                  className={`px-4 py-2 rounded-full font-mono text-sm uppercase tracking-widest transition-colors ${feedType === 'global' ? 'bg-white text-black' : 'text-neutral-500 hover:text-white'}`}
                >
                  Global
                </button>
                <button 
                  type="button"
                  onClick={() => setFeedType('dms')}
                  className={`px-4 py-2 rounded-full font-mono text-sm uppercase tracking-widest transition-colors ${feedType === 'dms' ? 'bg-white text-black' : 'text-neutral-500 hover:text-white'}`}
                >
                  Messages
                </button>
                {currentUser?.isOwner && (
                  <button 
                    type="button"
                    onClick={() => setFeedType('admin')}
                    className={`px-4 py-2 rounded-full font-mono text-sm uppercase tracking-widest transition-colors ${feedType === 'admin' ? 'bg-amber-500 text-black' : 'text-amber-500/70 hover:text-amber-500'}`}
                  >
                    Admin
                  </button>
                )}
                {feedType === 'dms' && (
                  <button 
                    type="button"
                    onClick={() => setIsCreatingGroup(true)}
                    className="ml-auto flex items-center gap-2 px-3 py-1.5 rounded-lg border border-white/10 hover:bg-white/5 transition-colors text-xs font-mono uppercase text-neutral-300"
                  >
                    <Users size={14} /> Create Group
                  </button>
                )}
              </div>

              {feedType === 'admin' && currentUser?.isOwner ? (
                <div className="bg-[#0A0A0A] border border-white/10 rounded-3xl p-6 sm:p-8">
                  <h2 className="text-2xl font-semibold mb-6">Owner Dashboard</h2>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
                    <div className="bg-white/5 p-4 rounded-xl">
                        <div className="text-3xl font-mono mb-1">{users.length}</div>
                        <div className="text-xs text-neutral-500 uppercase">Total Users</div>
                    </div>
                    <div className="bg-white/5 p-4 rounded-xl">
                        <div className="text-3xl font-mono mb-1">{threads.length}</div>
                        <div className="text-xs text-neutral-500 uppercase">Total Threads</div>
                    </div>
                    <div className="bg-white/5 p-4 rounded-xl">
                        <div className="text-3xl font-mono mb-1">{threads.filter(t => t.isGroup).length}</div>
                        <div className="text-xs text-neutral-500 uppercase">Groups</div>
                    </div>
                    <div className="bg-white/5 p-4 rounded-xl">
                        <div className="text-3xl font-mono mb-1">{threads.reduce((acc, t) => acc + t.posts.length, 0)}</div>
                        <div className="text-xs text-neutral-500 uppercase">Total Messages</div>
                    </div>
                  </div>
                  
                  <h3 className="text-xl font-semibold mb-4 text-amber-500">Global Actions</h3>
                  <div className="flex flex-wrap gap-4 mb-8">
                    <button type="button" onClick={() => { localStorage.setItem('void_global_prank', 'poop'); setPrank('poop'); setTimeout(() => { localStorage.removeItem('void_global_prank'); setPrank(null); }, 10000); }} className="bg-amber-900/50 hover:bg-amber-800/50 text-amber-500 border border-amber-500/50 px-4 py-2 rounded-xl transition-colors font-mono text-sm">
                        Drop Poops 💩
                    </button>
                    <button type="button" onClick={() => { localStorage.setItem('void_global_prank', 'spin'); setPrank('spin'); setTimeout(() => { localStorage.removeItem('void_global_prank'); setPrank(null); }, 5000); }} className="bg-purple-900/50 hover:bg-purple-800/50 text-purple-400 border border-purple-500/50 px-4 py-2 rounded-xl transition-colors font-mono text-sm">
                        Spin Screen 🌪️
                    </button>
                    <button type="button" onClick={() => { localStorage.setItem('void_global_prank', 'shake'); setPrank('shake'); setTimeout(() => { localStorage.removeItem('void_global_prank'); setPrank(null); }, 5000); }} className="bg-red-900/50 hover:bg-red-800/50 text-red-400 border border-red-500/50 px-4 py-2 rounded-xl transition-colors font-mono text-sm">
                        Earthquake 💥
                    </button>
                  </div>

                  <h3 className="text-xl font-semibold mb-4">All Users Content</h3>
                  <div className="flex flex-col gap-2">
                    {users.map(u => (
                        <div key={u.id} className="flex flex-col sm:flex-row items-center justify-between p-4 bg-white/5 rounded-xl border border-white/5">
                            <div className="flex items-center gap-3 w-full sm:w-auto overflow-hidden">
                                <div className="w-10 h-10 rounded-full bg-neutral-800 overflow-hidden shrink-0">
                                  {u.avatar ? <img src={u.avatar} className="w-full h-full object-cover"/> : <UserIcon size={20} className="text-neutral-500 mx-auto mt-2.5" />}
                                </div>
                                <div className="min-w-0">
                                  <div className="font-semibold text-white flex items-center gap-2 truncate">
                                      <span className="truncate">{u.displayName || u.username}</span>
                                      {u.isOwner && <BadgeCheck size={16} className="text-green-500 shrink-0" />}
                                      {u.isVerified && !u.isOwner && <BadgeCheck size={16} className="text-blue-500 shrink-0" />}
                                      {u.isBanned && <Ban size={16} className="text-red-500 shrink-0" />}
                                  </div>
                                  <div className="text-xs text-neutral-500 font-mono truncate">@{u.username} • UID: {u.id}</div>
                                </div>
                            </div>
                            {u.id !== currentUser.id && (
                              <div className="flex gap-2 mt-3 sm:mt-0 w-full sm:w-auto">
                                  <button type="button" onClick={() => toggleVerify(u.id)} className="flex-1 sm:flex-none px-3 py-1.5 text-xs font-mono uppercase tracking-widest bg-white/10 hover:bg-white/20 rounded-lg">{u.isVerified ? 'Unverify' : 'Verify'}</button>
                                  <button type="button" onClick={() => toggleBan(u.id)} className="flex-1 sm:flex-none px-3 py-1.5 text-xs font-mono uppercase tracking-widest bg-red-500/20 text-red-400 hover:bg-red-500/30 rounded-lg">{u.isBanned ? 'Unban' : 'Ban'}</button>
                              </div>
                            )}
                        </div>
                    ))}
                  </div>
                </div>
              ) : ((feedType === 'global' 
                ? threads.filter(t => !t.isDM) 
                : threads.filter(t => t.isDM && t.participants?.includes(currentUser.id))
              )).length === 0 ? (
                <div className="flex flex-col items-center justify-center py-32 text-center border border-white/5 rounded-3xl bg-white/[0.01]">
                  <MessageSquare size={48} className="text-neutral-700 mb-6" />
                  <h3 className="text-xl font-medium text-neutral-400 mb-2 font-mono uppercase tracking-widest">
                    {feedType === 'global' ? 'Empty Space' : 'Empty Space'}
                  </h3>
                  <p className="text-neutral-600 max-w-sm mx-auto mb-8 text-sm">
                    {feedType === 'global' 
                      ? 'No data. Initiate sequence.' 
                      : 'No active direct channels.'}
                  </p>
                  {feedType === 'global' && (
                    <button 
                      onClick={() => setIsCreating(true)}
                      className="bg-white text-black px-8 py-3 rounded-full font-mono text-sm tracking-widest hover:bg-neutral-200 transition-colors uppercase"
                    >
                      Initialize
                    </button>
                  )}
                </div>
              ) : (
                (feedType === 'global' ? threads.filter(t => !t.isDM) : threads.filter(t => t.isDM && t.participants?.includes(currentUser.id))).map(t => {
                  const author = getUser(t.authorId);
                  const isDM = t.isDM;
                  const otherUserId = isDM ? t.participants?.find(id => id !== currentUser.id) : null;
                  const otherUser = otherUserId ? getUser(otherUserId) : null;

                  return (
                    <motion.div
                      key={t.id} whileHover={{ scale: 1.005 }} whileTap={{ scale: 0.995 }}
                      onClick={() => setActiveId(t.id)}
                      className="p-5 border border-white/10 rounded-2xl bg-white/[0.02] hover:bg-white/[0.04] hover:border-white/20 transition-all cursor-pointer group relative"
                    >
                      {currentUser.isOwner && !isDM && (
                        <button 
                          onClick={(e) => { e.stopPropagation(); deleteThread(t.id); }}
                          className="absolute top-4 right-4 p-2 text-neutral-600 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors opacity-0 group-hover:opacity-100"
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                      <div className="flex justify-between items-start mb-3 pr-8">
                        <div className="flex items-center gap-3">
                           {t.isGroup && (
                             <div className="w-8 h-8 rounded-full overflow-hidden bg-neutral-800 shrink-0 border border-white/20">
                               {t.groupAvatar ? <img src={t.groupAvatar} className="w-full h-full object-cover" /> : <Users size={16} className="text-neutral-500 m-auto mt-2" />}
                             </div>
                           )}
                           <h2 className="text-lg font-medium text-white group-hover:text-blue-400 transition-colors line-clamp-1">
                             {t.isGroup ? t.title : (isDM ? (otherUser ? `Chat with ${otherUser.username}` : 'Deleted User') : t.title)}
                           </h2>
                        </div>
                      </div>
                      <div className="flex items-center justify-between text-xs text-neutral-500 font-mono">
                        <div className="flex items-center gap-3">
                          <span className={`${t.isGroup ? 'bg-green-500/20 text-green-400' : isDM ? 'bg-blue-500/20 text-blue-400' : 'bg-white/10 text-white/70'} px-2 py-1 rounded-md`}>
                            {t.isGroup ? 'Group' : isDM ? 'DM' : `#${t.id}`}
                          </span>
                          <span>{t.posts.length} messages</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {!isDM && author && (
                            <div className="flex items-center gap-1.5">
                              <div className="w-4 h-4 rounded-full overflow-hidden bg-neutral-800 shrink-0">
                                {t.isAnonymous ? <UserIcon size={12} className="text-neutral-500 m-auto mt-0.5" /> : (author.avatar && <img src={author.avatar} className="w-full h-full object-cover" />)}
                              </div>
                              <span className="truncate max-w-[100px]">{t.isAnonymous ? 'Anonymous' : (author.displayName || author.username)}</span>
                              {!t.isAnonymous && author.isOwner && <BadgeCheck size={12} className="text-green-500" />}
                              {!t.isAnonymous && !author.isOwner && author.isVerified && <BadgeCheck size={12} className="text-blue-500" />}
                            </div>
                          )}
                          {!isDM && <span className="opacity-50">•</span>}
                          <span>{formatTime(t.ts)}</span>
                        </div>
                      </div>
                    </motion.div>
                  );
                })
              )}
            </motion.div>
          )}

          {/* Create Thread */}
          {isCreating && (
            <motion.div key="create" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="max-w-2xl mx-auto w-full mt-12 bg-white/[0.02] border border-white/10 rounded-3xl p-8">
              <form onSubmit={createThread} className="flex flex-col gap-8">
                <div className="flex flex-col gap-4">
                  <label className="text-xs font-mono text-neutral-500 uppercase tracking-widest">Identity.Title</label>
                  <input
                    autoFocus value={newTitle} onChange={e => setNewTitle(e.target.value)}
                    placeholder="DEFINE_SEQUENCE..."
                    className="bg-transparent border-b-2 border-white/5 pb-4 text-2xl font-light outline-none focus:border-white transition-colors placeholder:text-neutral-800"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-3 cursor-pointer group">
                    <input type="checkbox" className="hidden" checked={isCreatingAnon} onChange={e => setIsCreatingAnon(e.target.checked)} />
                    <div className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${isCreatingAnon ? 'bg-white border-white' : 'border-white/20 group-hover:border-white/50'}`}>
                      {isCreatingAnon && <X size={14} className="text-black" />}
                    </div>
                    <span className="text-sm font-mono text-neutral-400 group-hover:text-white transition-colors uppercase">Anonymous Mode</span>
                  </label>
                  <button type="submit" disabled={!newTitle.trim()} className="bg-white text-black px-8 py-3 rounded-full font-mono text-sm tracking-widest hover:bg-neutral-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed uppercase">
                    Launch
                  </button>
                </div>
              </form>
            </motion.div>
          )}

          {/* Create Group */}
          {isCreatingGroup && (
            <motion.div key="create-group" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="max-w-2xl mx-auto w-full mt-12 bg-white/[0.02] border border-white/10 rounded-3xl p-8">
              <div className="flex items-center justify-between mb-8">
                 <h2 className="text-2xl font-semibold">Create Group</h2>
                 <button onClick={() => setIsCreatingGroup(false)} className="p-2 text-neutral-500 hover:text-white rounded-full transition-colors"><X size={20} /></button>
              </div>
              <form onSubmit={createGroup} className="flex flex-col gap-6">
                <div className="flex gap-4">
                   <div className="w-20 h-20 rounded-2xl border border-dashed border-white/20 bg-white/5 flex items-center justify-center shrink-0 cursor-pointer overflow-hidden relative group" onClick={() => document.getElementById('group-avatar-upload')?.click()}>
                     {newGroupAvatar ? <img src={newGroupAvatar} className="w-full h-full object-cover" /> : <ImageIcon className="text-neutral-500 group-hover:text-white transition-colors" />}
                     <input id="group-avatar-upload" type="file" accept="image/*" className="hidden" onChange={(e) => {
                       const file = e.target.files?.[0];
                       if(!file) return;
                       const reader = new FileReader();
                       reader.onload = ev => setNewGroupAvatar(ev.target?.result as string);
                       reader.readAsDataURL(file);
                     }} />
                   </div>
                   <div className="flex flex-col gap-2 flex-1 justify-center">
                     <label className="text-xs font-mono text-neutral-500 uppercase tracking-widest">Group Name</label>
                     <input
                       autoFocus value={newGroupTitle} onChange={e => setNewGroupTitle(e.target.value)}
                       placeholder="Enter group name..."
                       className="bg-transparent border-b border-white/20 pb-2 text-xl outline-none focus:border-white transition-colors placeholder:text-neutral-700"
                     />
                   </div>
                </div>

                <div className="flex flex-col gap-2 mt-4">
                  <label className="text-xs font-mono text-neutral-500 uppercase tracking-widest">Select Participants</label>
                  <div className="flex flex-col gap-2 max-h-[300px] overflow-y-auto pr-2">
                     {users.filter(u => u.id !== currentUser?.id).map(u => (
                        <label key={u.id} className="flex items-center justify-between p-3 rounded-xl border border-white/5 hover:border-white/10 bg-white/[0.01] hover:bg-white/[0.03] cursor-pointer transition-colors">
                           <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-full overflow-hidden bg-white/10">
                                 {u.avatar ? <img src={u.avatar} className="w-full h-full object-cover" /> : <UserIcon size={16} className="text-neutral-500 m-auto mt-2" />}
                              </div>
                              <span>{u.username}</span>
                           </div>
                           <input type="checkbox" checked={newGroupParticipants.includes(u.id)} onChange={e => e.target.checked ? setNewGroupParticipants([...newGroupParticipants, u.id]) : setNewGroupParticipants(newGroupParticipants.filter(id => id !== u.id))} className="accent-blue-500 w-4 h-4 cursor-pointer" />
                        </label>
                     ))}
                  </div>
                </div>
                
                <div className="flex justify-end mt-4">
                  <button type="submit" disabled={!newGroupTitle.trim() || newGroupParticipants.length === 0} className="bg-white text-black px-6 py-2.5 rounded-xl font-medium tracking-wide hover:bg-neutral-200 transition-colors uppercase disabled:opacity-50 disabled:cursor-not-allowed">
                    Create Group
                  </button>
                </div>
              </form>
            </motion.div>
          )}

          {/* Active Thread */}
          {activeId && activeThread && (
            <motion.div key="thread" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col h-full flex-1 pb-32">
              <div className="mb-8 py-6 border-b border-white/10">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-3">
                    <span className={`font-mono text-xs px-2 py-1 rounded-md ${activeThread.isGroup ? 'bg-green-500/20 text-green-400' : activeThread.isDM ? 'bg-blue-500/20 text-blue-400' : 'bg-white/10 text-white/70'}`}>
                      {activeThread.isGroup ? 'Group' : activeThread.isDM ? 'DM' : `#${activeThread.id}`}
                    </span>
                    <span className="font-mono text-xs text-neutral-500">{formatTime(activeThread.ts)}</span>
                  </div>
                  {currentUser.isOwner && !activeThread.isDM && (
                     <div className="flex gap-2">
                        {editingThreadId === activeThread.id ? (
                          <>
                            <button type="button" onClick={() => saveThreadTitle(activeThread.id)} className="text-xs font-mono px-3 py-1.5 rounded-lg border border-green-500/20 text-green-400 hover:bg-green-500/10 transition-colors uppercase">Save</button>
                            <button type="button" onClick={() => setEditingThreadId(null)} className="text-xs font-mono px-3 py-1.5 rounded-lg border border-white/20 text-neutral-300 hover:bg-white/10 transition-colors uppercase">Cancel</button>
                          </>
                        ) : (
                          <button type="button" onClick={() => { setEditingThreadId(activeThread.id); setEditThreadTempTitle(activeThread.title); }} className="text-xs font-mono px-3 py-1.5 rounded-lg border border-white/20 text-neutral-300 hover:bg-white/10 transition-colors uppercase">Edit Title</button>
                        )}
                        <button type="button" onClick={() => deleteThread(activeThread.id)} className="text-xs font-mono px-3 py-1.5 rounded-lg border border-red-500/20 text-red-400 hover:bg-red-500/10 transition-colors uppercase">Delete</button>
                     </div>
                  )}
                  {activeThread.isGroup && (
                     <div className="flex gap-2">
                        <button type="button" onClick={() => promptAddUserToGroup(activeThread.id)} className="text-xs font-mono px-3 py-1.5 rounded-lg border border-white/20 text-neutral-300 hover:bg-white/10 transition-colors uppercase">Add User</button>
                        <button type="button" onClick={() => copyGroupLink(activeThread.groupLink)} className="text-xs font-mono px-3 py-1.5 rounded-lg border border-white/20 text-neutral-300 hover:bg-white/10 transition-colors uppercase">Copy Link</button>
                        <button type="button" onClick={() => leaveGroup(activeThread.id)} className="text-xs font-mono px-3 py-1.5 rounded-lg border border-red-500/20 text-red-400 hover:bg-red-500/10 transition-colors uppercase">Leave Group</button>
                     </div>
                  )}
                </div>
                
                <div className="flex items-center gap-4">
                  {activeThread.isGroup && (
                    <div className="w-16 h-16 rounded-full overflow-hidden bg-neutral-800 shrink-0 border border-white/20">
                      {activeThread.groupAvatar ? <img src={activeThread.groupAvatar} className="w-full h-full object-cover" /> : <Users size={32} className="text-neutral-500 m-auto mt-4" />}
                    </div>
                  )}
                  {editingThreadId === activeThread.id ? (
                    <input autoFocus value={editThreadTempTitle} onChange={e => setEditThreadTempTitle(e.target.value)} className="bg-transparent border-b border-white/20 text-3xl font-semibold tracking-tight outline-none focus:border-white transition-colors w-full" />
                  ) : (
                    <div className="flex flex-col">
                      <h1 className="text-3xl font-semibold tracking-tight">
                        {activeThread.isGroup 
                          ? activeThread.title
                          : activeThread.isDM 
                            ? (() => {
                                const otherUserId = activeThread.participants?.find(id => id !== currentUser.id);
                                const otherUser = otherUserId ? getUser(otherUserId) : null;
                                return otherUser ? `Chat with ${otherUser.username}` : 'Chat with Deleted User';
                              })() 
                            : activeThread.title}
                      </h1>
                      {activeThread.isGroup && activeThread.participants && (
                        <div className="text-sm font-mono text-neutral-500 mt-1">
                          {activeThread.participants.length} Participant(s) 
                          {activeThread.groupLink && ` • UID: ${activeThread.groupLink}`}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex-1 flex flex-col gap-6">
                {activeThread.posts.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center pt-20">
                    <MessageSquare size={40} className="text-neutral-800 mb-4" />
                    <p className="text-neutral-500 max-w-sm mb-2">It is quiet here.</p>
                    <p className="text-neutral-600 text-sm">Send a message or attach a file to begin.</p>
                  </div>
                ) : (
                  activeThread.posts.map((p, i) => {
                    const author = getUser(p.authorId);
                    return (
                      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} key={p.id} className="flex gap-4 group">
                        {/* Avatar */}
                        <div 
                          onClick={() => !p.isAnonymous && author && setViewProfileId(author.id)}
                          className={`w-10 h-10 rounded-full overflow-hidden border border-white/10 bg-neutral-900 shrink-0 flex items-center justify-center ${!p.isAnonymous ? 'cursor-pointer hover:border-white/40 transition-colors' : ''}`}
                        >
                          {p.isAnonymous ? <UserIcon size={20} className="text-neutral-700" /> : (author?.avatar ? <img src={author.avatar} className="w-full h-full object-cover" /> : <UserIcon size={20} className="text-neutral-600" />)}
                        </div>
                        
                        <div className="flex-1 min-w-0">
                          {/* Post Header */}
                          <div className="flex items-center gap-2 mb-1">
                            <span 
                              onClick={() => !p.isAnonymous && author && setViewProfileId(author.id)}
                              className={`font-medium ${!p.isAnonymous ? 'hover:underline cursor-pointer' : ''}`}
                            >
                              {p.isAnonymous ? 'Anonymous' : (author?.displayName || author?.username || 'Unknown')}
                            </span>
                            {!p.isAnonymous && author?.isOwner && <span title="Owner"><BadgeCheck size={16} className="text-green-500" /></span>}
                            {!p.isAnonymous && !author?.isOwner && author?.isVerified && <span title="Verified"><BadgeCheck size={16} className="text-blue-500" /></span>}
                            <span className="font-mono text-[10px] text-neutral-600 ml-2">{formatTime(p.ts)}</span>
                            
                            <div className="ml-auto flex items-center opacity-0 group-hover:opacity-100 transition-opacity">
                              <button 
                                onClick={() => setReplyingToId(p.id)}
                                className="p-1.5 text-neutral-500 hover:text-white rounded-md transition-colors"
                                title="Reply"
                              >
                                <Reply size={14} />
                              </button>
                              {currentUser.isOwner && (
                                <button 
                                  onClick={() => deletePost(activeThread.id, p.id)}
                                  className="p-1.5 text-neutral-600 hover:text-red-500 hover:bg-red-500/10 rounded-md transition-colors"
                                  title="Delete"
                                >
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </div>
                          </div>
                          
                          {/* Replied To Snippet */}
                          {p.replyToId && activeThread.posts.find(rp => rp.id === p.replyToId) && (
                            <div className="mb-2 p-2 pl-3 border-l-2 border-white/20 bg-white/[0.02] rounded-r-md text-sm text-neutral-400">
                              <div className="font-medium text-xs mb-1">
                                {(()=>{
                                  const rp = activeThread.posts.find(rp => rp.id === p.replyToId)!;
                                  const rAuthor = getUser(rp.authorId);
                                  return rp.isAnonymous ? 'Anonymous' : (rAuthor?.username || 'Unknown');
                                })()}
                              </div>
                              <span className="line-clamp-2 italic">
                                {activeThread.posts.find(rp => rp.id === p.replyToId)?.text || 'Attachment'}
                              </span>
                            </div>
                          )}

                          {/* Post Content */}
                          {p.text && (
                            <div className="markdown-body whitespace-pre-wrap break-words leading-relaxed text-neutral-200 text-[15px] [&>*:first-child]:mt-0 [&>*:last-child]:mb-0 [&_a]:text-blue-400 [&_a]:underline [&_a]:hover:text-blue-300 [&_strong]:font-bold [&_em]:italic [&_code]:bg-white/10 [&_code]:px-1 [&_code]:rounded [&_pre]:bg-white/5 [&_pre]:p-2 [&_pre]:rounded-md [&_pre_code]:bg-transparent">
                              <Markdown>{p.text}</Markdown>
                            </div>
                          )}

                          {/* Attachments Display */}
                          {p.attachments && p.attachments.length > 0 && (
                            <div className="flex flex-col gap-3 mt-3">
                              {p.attachments.map(att => (
                                att.type.startsWith('image/') ? (
                                  <a key={att.id} href={att.url} target="_blank" rel="noreferrer" className="block w-fit max-w-full rounded-lg overflow-hidden border border-white/10 hover:border-white/30 transition-colors bg-black/20">
                                    <img src={att.url} alt={att.name} className="max-w-[300px] sm:max-w-[400px] w-full h-auto object-contain" />
                                  </a>
                                ) : att.type.startsWith('video/') ? (
                                  <video key={att.id} src={att.url} controls className="block max-w-[300px] sm:max-w-[400px] w-full rounded-lg border border-white/10" />
                                ) : (
                                  <a key={att.id} href={att.url} download={att.name} className="flex items-center gap-3 p-3 w-fit max-w-full rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 transition-colors">
                                    <FileIcon size={20} className="text-blue-400 shrink-0" />
                                    <div className="flex-1 min-w-0">
                                      <p className="text-sm truncate text-neutral-300">{att.name}</p>
                                    </div>
                                    <Download size={16} className="text-neutral-500 shrink-0" />
                                  </a>
                                )
                              ))}
                            </div>
                          )}
                        </div>
                      </motion.div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Initialize Thread FAB */}
      <AnimatePresence>
        {!activeId && !isCreating && !isCreatingGroup && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.8, y: 20 }} 
            animate={{ opacity: 1, scale: 1, y: 0 }} 
            exit={{ opacity: 0, scale: 0.8, y: 20 }}
            className="fixed bottom-8 right-8 z-40"
          >
            <button 
              onClick={() => setIsCreating(true)}
              className="bg-white text-black w-14 h-14 rounded-full flex items-center justify-center shadow-xl hover:scale-105 hover:bg-neutral-200 transition-all group"
            >
              <Plus size={24} className="group-hover:rotate-90 transition-transform" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Composer */}
      <AnimatePresence>
        {activeId && (
          <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} className="fixed bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-[#050505] via-[#050505] to-transparent pt-12 pointer-events-none">
            <div className="max-w-4xl mx-auto pointer-events-auto">
              
              {replyingToId && activeThread?.posts.find(p => p.id === replyingToId) && (
                <div className="bg-[#0A0A0A] border border-white/20 border-b-0 rounded-t-2xl p-3 flex items-center justify-between shadow-lg">
                  <div className="flex items-center gap-2 text-sm text-neutral-400 overflow-hidden">
                    <Reply size={14} className="shrink-0" />
                    <span className="font-medium shrink-0">Replying to {(()=>{
                       const rp = activeThread.posts.find(p => p.id === replyingToId)!;
                       const rAuthor = getUser(rp.authorId);
                       return rp.isAnonymous ? 'Anonymous' : (rAuthor?.username || 'Unknown');
                    })()}:</span>
                    <span className="truncate italic">{activeThread.posts.find(p => p.id === replyingToId)?.text || 'Attachment'}</span>
                  </div>
                  <button onClick={() => setReplyingToId(null)} className="p-1 hover:bg-white/10 rounded-full transition-colors text-neutral-500 hover:text-white shrink-0"><X size={14} /></button>
                </div>
              )}

              <div className={`bg-[#0A0A0A] border border-white/10 shadow-2xl overflow-hidden focus-within:border-white/30 transition-colors ${replyingToId ? 'rounded-b-2xl' : 'rounded-2xl'}`}>
                
                {attachments.length > 0 && (
                  <div className="flex gap-3 p-3 border-b border-white/10 overflow-x-auto">
                    {attachments.map(att => (
                      <div key={att.id} className="relative group shrink-0">
                        {att.type.startsWith('image/') ? (
                          <div className="w-16 h-16 rounded-lg overflow-hidden border border-white/20">
                            <img src={att.url} alt={att.name} className="w-full h-full object-cover" />
                          </div>
                        ) : (
                          <div className="w-16 h-16 rounded-lg border border-white/20 bg-white/5 flex flex-col items-center justify-center p-1">
                            <FileIcon size={20} className="text-neutral-400 mb-1" />
                            <span className="text-[8px] text-neutral-500 truncate w-full text-center">{att.name}</span>
                          </div>
                        )}
                        <button type="button" onClick={() => removeAttachment(att.id)} className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity shadow-lg"><X size={12} /></button>
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={addPost} className="flex items-end p-2 gap-2 relative">
                  <div className="absolute -top-12 left-4 flex items-center gap-2">
                    <label className="flex items-center gap-2 cursor-pointer bg-white/5 border border-white/10 px-3 py-1.5 rounded-full hover:bg-white/10 transition-colors pointer-events-auto shadow-lg backdrop-blur-md">
                      <div className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors ${isCreatingAnon ? 'bg-white border-white' : 'border-white/30'}`}>
                        {isCreatingAnon && <div className="w-2 h-2 bg-black rounded-full" />}
                      </div>
                      <input type="checkbox" className="hidden" checked={isCreatingAnon} onChange={e => setIsCreatingAnon(e.target.checked)} />
                      <span className="text-[10px] font-mono text-neutral-300 uppercase tracking-widest">Anon</span>
                    </label>
                  </div>
                  <input type="file" multiple ref={fileInputRef} onChange={handleFileSelect} className="hidden" />
                  <button type="button" onClick={() => fileInputRef.current?.click()} className="p-3 text-neutral-400 hover:text-white hover:bg-white/10 rounded-xl transition-colors shrink-0" title="Attach file (Max 2MB)">
                    <Paperclip size={20} />
                  </button>
                  
                  <textarea
                    value={newPost} onChange={e => setNewPost(e.target.value)} placeholder="Type a message..."
                    className="flex-1 bg-transparent border-none outline-none resize-none max-h-32 min-h-[44px] py-3 px-2 text-[15px]"
                    rows={1}
                    onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); addPost(e); } }}
                    onInput={(e) => {
                      const target = e.target as HTMLTextAreaElement;
                      target.style.height = 'auto';
                      target.style.height = `${Math.min(target.scrollHeight, 128)}px`;
                    }}
                  />
                  
                  <button type="submit" disabled={!newPost.trim() && attachments.length === 0} className="p-3 bg-white text-black rounded-xl hover:bg-neutral-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shrink-0">
                    <Send size={20} className="ml-0.5" />
                  </button>
                </form>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
