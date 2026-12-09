import { createChat, getChat, getChatByOtherId, getChats } from "../api/chats";
import type { IMessage } from "../api/messages";
import type { IUser } from "../providers/UserProvider";

export type ChatData = {
  _id: string;
  users: IUser[];
  latestMessage?: IMessage | null;
  isTyping?: boolean;
};

export class Chat {
  public isDraft = true;
  public id: string;
  public users: IUser[];
  public latestMessage: IMessage | null = null;
  public isTyping = false;

  private _currentUser: IUser;
  private _otherUser?: IUser;

  constructor(currentUser: IUser, otherUser?: IUser, id?: string) {
    this._currentUser = currentUser;
    this._otherUser = otherUser;
    this.users = otherUser ? [currentUser, otherUser] : [currentUser];

    if (id) {
      this.id = id;
      this.isDraft = false;
    } else {
      this.id = crypto.randomUUID();
    }
  }

  static fromData(currentUser: IUser, data: ChatData) {
    const otherUser = data.users.find((user) => user._id !== currentUser._id);
    const chat = new Chat(currentUser, otherUser, data._id);
    chat.users = data.users;
    chat.latestMessage = data.latestMessage ?? null;
    chat.isTyping = data.isTyping ?? false;
    return chat;
  }

  async create() {
    if (!this.isDraft || !this._otherUser) return null;

    const res: ChatData | null = await createChat(
      this._currentUser._id,
      this._otherUser._id,
    );
    if (!res) return null;

    this.updateFromData(res);
    return this;
  }

  async get(chatId?: string) {
    const res: ChatData | null = chatId
      ? await getChat(this._currentUser._id, chatId)
      : this._otherUser
        ? await getChatByOtherId(this._otherUser._id)
        : null;

    if (!res) return null;

    this.updateFromData(res);
    return this;
  }

  withLatestMessage(latestMessage: IMessage) {
    const chat = this.copy();
    chat.latestMessage = latestMessage;
    return chat;
  }

  withTypingStatus(isTyping: boolean) {
    const chat = this.copy();
    chat.isTyping = isTyping;
    return chat;
  }

  private updateFromData(data: ChatData) {
    this.id = data._id;
    this.users = data.users;
    this._otherUser = data.users.find(
      (user) => user._id !== this._currentUser._id,
    );
    this.latestMessage = data.latestMessage ?? null;
    this.isTyping = data.isTyping ?? false;
    this.isDraft = false;
  }

  private copy() {
    const chat = new Chat(
      this._currentUser,
      this._otherUser,
      this.id ?? undefined,
    );
    chat.latestMessage = this.latestMessage;
    chat.isTyping = this.isTyping;
    return chat;
  }
}

export class Chats {
  public array: Chat[];

  constructor(chats: Chat[] = []) {
    this.array = chats;
  }

  async get(currentUser: IUser) {
    const res: ChatData[] | null = await getChats(currentUser._id);
    if (!res) return null;

    this.array = res.map((chat) => Chat.fromData(currentUser, chat));
    return this.array;
  }
}
