import { describe, it, expect } from "vitest";
import { parseScannedQueueTarget } from "@/components/QRScannerModal";

describe("parseScannedQueueTarget", () => {
  it("parses full qblink.tech join URLs into in-app routes", () => {
    expect(
      parseScannedQueueTarget("https://qblink.tech/join/62f8e68d-b3a4-4ba6-8771-1fd221c7935a")
    ).toBe("/join/62f8e68d-b3a4-4ba6-8771-1fd221c7935a");
  });

  it("parses pickup and display URLs with query strings", () => {
    expect(
      parseScannedQueueTarget("https://qblink.tech/pickup/efa402fe-ed73-47e4-8297-4bb28127c078?src=qr")
    ).toBe("/pickup/efa402fe-ed73-47e4-8297-4bb28127c078?src=qr");
  });

  it("accepts raw UUIDs as queue joins", () => {
    expect(parseScannedQueueTarget("62f8e68d-b3a4-4ba6-8771-1fd221c7935a")).toBe(
      "/join/62f8e68d-b3a4-4ba6-8771-1fd221c7935a"
    );
  });

  it("rejects unrelated URLs or empty payloads", () => {
    expect(parseScannedQueueTarget("")).toBeNull();
    expect(parseScannedQueueTarget("https://example.com/hello")).toBeNull();
  });
});
