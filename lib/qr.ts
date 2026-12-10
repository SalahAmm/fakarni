import "server-only";

import QRCode from "qrcode";

export async function qrSvg(
  value: string,
  width = 220,
  dark = "#1d1915",
  light = "#fffdf9",
): Promise<string> {
  return QRCode.toString(value, {
    type: "svg",
    errorCorrectionLevel: "M",
    margin: 1,
    width,
    color: { dark, light },
  });
}
