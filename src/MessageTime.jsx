import React from 'react';
import {messageTime} from '../server/chat-time.mjs';
export default function MessageTime({at}){
 const time=messageTime(at);
 return time?<time className="message-time" dateTime={time.iso} title={time.title}>{time.label}</time>:null;
}
