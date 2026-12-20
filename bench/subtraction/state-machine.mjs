import {socketReplay} from '../../scenes/explainers/state-machine/model.ts';
import {svg,rect,label,path,paper,red,teal,navy} from './ink.mjs';

function delivery(events){
  const {ready,branch,delivered}=socketReplay(events);
  const open=branch==='queue';
  const status=branch==='throw'?'Throws an error':open?'Queued for delivery':'Returns silently';
  return t=>{
    const arrived=open&&t<1?delivered-1:delivered;
    const x=open?62+358*t:62+117*t;
    return svg(`${ready}. ${status}. Server received ${arrived}.`,
      label(300,59,ready,42,open?teal:red)+label(300,101,status,25)+
      rect(55,194,490,3)+rect(262,133,13,open?24:124,open?teal:red)+
      (open?rect(262,234,13,23,teal):'')+
      rect(420,138,146,116,navy)+label(493,216,arrived,61,paper)+
      (open&&t===1?'':rect(x,170,74,50,red)+path(`M${x} 170l37 28 37 -28v4l-37 28 -37 -28Z`,paper))+
      label(115,304,'send()',27)+label(492,304,'Received',27));
  };
}
export function story(tell){
  const early=['send()'], onTime=[...early,'server accepts','send()'];
  tell('A message too soon','You type “hi” while a WebSocket is connecting. The first send() throws an error. The server has nothing to read. Opening the connection later will not rescue the message.',delivery(early));
  tell('Send it again after open','The server accepts the connection. This time send() queues “hi”. Our test server counts one message. Now call close(), then send “bye” immediately. Will you see another error?',delivery(onTime),1.5);
  tell('The missing farewell','Calling close() changes the state immediately. In CLOSING, send() returns normally but queues nothing. The count stays at one. Queue the farewell while OPEN. If delivery matters, wait for the server to acknowledge it before closing.',delivery([...onTime,'close()','send()']),1);
}
