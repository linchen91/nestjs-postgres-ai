export interface TrafficEvent {
  deviceid: string;
  devicename: string;
  status: string;
  type: string;
  eventtime: string;
}

export class EventInDto {
  deviceid: string;
  devicename: string;
  status: string;
  type: string;
  eventtime?: string;
}
