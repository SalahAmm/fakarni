import "server-only";

import QRCode from "qrcode";

export async function qrSvg(
  value: string,
  width = 220,
  dark = "#000000",
  light = "#ffffff",
): Promise<string> {
  return QRCode.toString(value, {
    type: "svg",
    errorCorrectionLevel: "Q",
    margin: 4,
    width,
    color: { dark, light },
  });
}
