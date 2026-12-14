const c = await import("file:///D:/fakarni/lib/i18n/v2/customer.ts");
for (const l of ["ar","fr"]) {
  const k = l === "ar" ? c.customerAr : c.customerFr;
  console.log(l, "name=", JSON.stringify(k.claim.name), "nameOptional=", JSON.stringify(k.claim.nameOptional), "phone=", JSON.stringify(k.claim.phone));
}
