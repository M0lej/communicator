import { useCallback, useEffect, useRef, useState } from "react";
import { useUserContext, type IUser } from "../providers/UserProvider";
import { Chat, Chats, type ChatData } from "../models/chat";
import ChatLink from "../components/ChatLink";
import { useWSContext } from "../providers/WSProvider";
import type {
  IWSIncomingActive,
  IWSIncomingChat,
  IWSIncomingMessage,
  IWSIncomingTyping,
} from "../api/ws";
import ChatWindow, { type IChatMethodsRef } from "./Chat";
import { clamp } from "../utilities/clamp";

import { useLocation, useNavigate } from "react-router-dom";
import ChatLinkSkeleton from "../components/ChatLinkSkeleton";
import {
  FriendsActivityIndicator,
  type FriendsActivityIndicatorHandle,
} from "../components/FriendsActivityIndicator";

export default function Home() {
  const [chats, setChats] = useState<Chats>(new Chats());
  const [selectedChat, setSelectedChat] = useState<Chat | null>(null);
  const selectedChatMethodsRef = useRef<IChatMethodsRef | null>(null);

  const homeContainerRef = useRef<HTMLDivElement | null>(null);
  const FriendsActivityIndicatorRef =
    useRef<FriendsActivityIndicatorHandle | null>(null);

  const { user } = useUserContext();
  const { service } = useWSContext();
  const [chatWidth, setChatWidth] = useState<number | null>();
  const [isResizingChat, setIsResizingChat] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const [isChatFullscreen, setIsChatFullscreen] = useState(false);

  const [isChatsLoading, setIsChatsLoading] = useState(true);

  useEffect(() => {
    const state = location.state as { selectedChat?: ChatData } | null;
    const chatData = state?.selectedChat;

    if (!chatData || !user) return;

    const chat = Chat.fromData(user, chatData);
    setSelectedChat(chat);
    setChats((chats) =>
      chats.array.some((ch) => ch.id === chat.id)
        ? chats
        : new Chats([...chats.array, chat]),
    );

    navigate("/", { replace: true, state: null });
  }, [location.state, navigate, user]);

  useEffect(() => {
    if (!service) {
      return;
    }

    service.onMessage = receiveUpdates;
    return () => {
      if (service.onMessage === receiveUpdates) {
        service.onMessage = null;
      }
    };
  }, [service]);

  useEffect(() => {
    async function fetchChats() {
      if (!user) {
        setIsChatsLoading(false);
        return;
      }

      setIsChatsLoading(true);

      try {
        const collection = new Chats();
        const res = await collection.get(user);
        if (res) setChats(collection);
      } finally {
        setIsChatsLoading(false);
      }
    }

    void fetchChats();
  }, [user]);

  const receiveUpdates = useCallback(
    (event: MessageEvent) => {
      if (!event.data) {
        return;
      }

      const data:
        | IWSIncomingMessage
        | IWSIncomingTyping
        | IWSIncomingActive
        | IWSIncomingChat = JSON.parse(event.data);

      switch (data.type) {
        case "MESSAGE":
          updateChatsLatestMessage(data);
          selectedChatMethodsRef.current?.receiveNewMessage(data);
          break;
        case "TYPING":
          updateChatsIsTypingStatus(data);
          selectedChatMethodsRef.current?.receiveNewTypingStatus(data);
          break;
        case "ACTIVE":
          FriendsActivityIndicatorRef.current?.refreshFriends(data);
          selectedChatMethodsRef.current?.receiveNewStatus(data);
          break;
        case "NEW_CHAT":
          updateChats(data);
          break;
      }
    },
    [user],
  );

  function updateChatsLatestMessage(data: IWSIncomingMessage) {
    setChats(
      (chats) =>
        new Chats(
          chats.array.map((chat) =>
            chat.id === data.message.chatId
              ? chat.withLatestMessage(data.message)
              : chat,
          ),
        ),
    );
  }

  function updateChatsIsTypingStatus(data: IWSIncomingTyping) {
    setChats(
      (chats) =>
        new Chats(
          chats.array.map((chat) =>
            chat.id === data.content.chatId
              ? chat.withTypingStatus(data.content.content)
              : chat,
          ),
        ),
    );
  }

  function updateChats(data: IWSIncomingChat) {
    if (!user) return;
    const newChat = Chat.fromData(user, data.content.content);

    setChats((chats) =>
      chats.array.some((chat) => chat.id === newChat.id)
        ? chats
        : new Chats([...chats.array, newChat]),
    );
  }

  function hideChat() {
    setSelectedChat(null);
  }

  function onChatResizeStart(event: React.PointerEvent<HTMLDivElement>) {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsResizingChat(true);
    resizeChatToPointer(event.clientX);
  }

  function onChatResizeDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      resizeChatToPointer(event.clientX);
    }
  }

  function onChatResizeEnd() {
    setIsResizingChat(false);
  }

  function resizeChatToPointer(clientX: number) {
    const bounds = homeContainerRef.current?.getBoundingClientRect();
    if (!bounds) return;

    setChatWidth(
      clamp(bounds.right - clientX, bounds.width / 4, (bounds.width * 3) / 4),
    );
  }

  async function openChat(otherUser: IUser) {
    const chatExists = chats.array.find((chat) =>
      chat.users.some((chatUser) => chatUser._id === otherUser._id),
    );

    if (chatExists) {
      setSelectedChat(chatExists);
      return;
    }
    if (!user) {
      return;
    }

    const chat = new Chat(user, otherUser);
    updateChatsAndSelect(chat);
  }

  function updateChatsAndSelect(newChat: Chat) {
    setChats((chats) => new Chats([...chats.array, newChat]));
    setSelectedChat(newChat);
  }

  function changeChatFullscreenState() {
    setIsChatFullscreen((isChatFullscreen) => !isChatFullscreen);
  }
  return (
    <div
      ref={homeContainerRef}
      className={`relative flex h-full min-h-0 w-full overflow-hidden bg-[#f7f8fa] ${isResizingChat ? "select-none" : ""}`}
    >
      <section
        className={`flex min-h-0 shrink-0 flex-col border-r border-slate-200 bg-white ${
          selectedChat ? "max-sm:hidden" : "w-full"
        } md:w-70 lg:w-[320px]`}
        style={
          selectedChat
            ? {
                width: isChatFullscreen
                  ? "100%"
                  : chatWidth
                    ? `calc(100% - ${chatWidth}px)`
                    : "50%",
              }
            : undefined
        }
      >
        <FriendsActivityIndicator
          ref={FriendsActivityIndicatorRef}
          onClick={openChat}
        />
        <div className="min-h-0 flex-1 overflow-y-auto">
          <h2 className="px-4 pb-2 pt-4 text-[15px] font-bold text-slate-900">
            Direct messages
          </h2>

          {isChatsLoading
            ? Array.from({ length: 5 }, (_, index) => (
                <ChatLinkSkeleton
                  key={index}
                  className="w-full rounded-md px-3"
                />
              ))
            : user &&
              chats.array.map((chat) => (
                <ChatLink
                  chat={chat}
                  key={chat.id ?? `draft-${chat.users[1]?._id}`}
                  selected={selectedChat?.id === chat.id}
                  className="mx-2 w-[calc(100%-1rem)] rounded-md"
                  onClick={() => setSelectedChat(chat)}
                />
              ))}
          {!isChatsLoading && chats.array.length === 0 && (
            <p className="px-4 py-4 text-sm text-slate-500">
              No conversations yet. Start a chat with a friend.
            </p>
          )}
        </div>
      </section>
      {selectedChat && (
        <section
          className={`absolute right-0 z-10 flex h-full min-h-0 origin-right flex-col border-l border-slate-200 bg-white shadow-lg ${
            isChatFullscreen
              ? "inset-y-0 w-full"
              : "inset-y-0 w-1/2 max-sm:inset-0 max-sm:w-full!"
          } ${
            isResizingChat
              ? "transition-none"
              : "transition-[width] duration-300 ease-in-out"
          }`}
          style={
            chatWidth && !isChatFullscreen
              ? { width: `${chatWidth}px` }
              : undefined
          }
        >
          {!isChatFullscreen && (
            <div
              className="absolute inset-y-0 -left-5 z-10 hidden w-10 touch-none cursor-col-resize select-none md:block"
              onPointerDown={onChatResizeStart}
              onPointerMove={onChatResizeDrag}
              onPointerUp={onChatResizeEnd}
              onPointerCancel={onChatResizeEnd}
              onLostPointerCapture={onChatResizeEnd}
            />
          )}
          <ChatWindow
            chat={selectedChat}
            ref={selectedChatMethodsRef}
            hideChat={hideChat}
            isFullscreen={isChatFullscreen}
            changeFullscreenState={changeChatFullscreenState}
          />
        </section>
      )}
    </div>
  );
}
