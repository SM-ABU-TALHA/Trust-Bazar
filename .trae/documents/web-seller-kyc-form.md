# Web Seller KYC Form

## Context

নতুন OTP account buyer হিসেবে তৈরি হয়। Seller হতে হলে backend-এর existing `/kyc/seller` flow-তে NID front, NID back, selfie ও consent জমা দিয়ে approval প্রয়োজন। Mobile-এ flow আছে, কিন্তু web-এ শুধু buyer NID form আছে। Web থেকেই seller verification submit ও status দেখা যাবে—একই account-এর buyer role অক্ষত থাকবে।

## Implementation

1. **Seller verification route ও form**
   - নতুন `web/src/app/[locale]/verify/seller/page.tsx`; existing buyer page-এর মতো `requireUser`, `setRequestLocale` ও centered layout ব্যবহার করবে।
   - নতুন `web/src/components/kyc/seller-kyc-form.tsx`; buyer form-এর UI pattern অনুসরণ করবে, কিন্তু seller-specific status/payload ব্যবহার করবে।
   - NID front, NID back ও selfie—তিনটি required JPEG/PNG image, সর্বোচ্চ 12 MB। Preview, upload progress, validation error, retry/remove থাকবে।

2. **Existing media ও KYC API reuse**
   - প্রতিটি image আলাদাভাবে `/media/sign` (`purpose: 'kyc'`, `count: 1`) → signed `PUT` → `/media/{id}/complete`; শুধু `clean` media গ্রহণ করবে।
   - Consent `v1` নিয়ে `POST /kyc/seller`-এ `nidFrontMediaId`, `nidBackMediaId`, `selfieMediaId`, `consentVersion` পাঠাবে।
   - কোনো backend route/schema বা `API_spec.md` পরিবর্তন নেই।

3. **Seller status ও role unlock**
   - Mount ও submission-এর পরে `/kyc/status` পড়বে; `roles` মধ্যে `seller` থাকলে approved, আর latest submission `scope: 'seller'` হলে তার `pending`/`pending-vendor`/`approved`/`rejected` status ও `reasonCode` দেখাবে।
   - Submit-এর পরে ৫ সেকেন্ড interval-এ poll করবে; terminal status-এ polling বন্ধ করবে। Rejection-এর পরে নতুন করে submit করা যাবে।
   - Approval পেলে existing `/auth/refresh` দিয়ে নতুন access token নেবে, তারপর `/me` দিয়ে full user refresh করবে এবং `authStore`/`AuthProvider.login` update করবে—যাতে seller role নিয়ে UI সঙ্গে সঙ্গে unlock হয়। Refresh ব্যর্থ হলে retryable error দেখাবে।
   - Buyer account-এর অন্যান্য roles অপরিবর্তিত রাখবে।

4. **Entry points ও translations**
   - `web/src/app/[locale]/me/page.tsx`: seller role না থাকলে `/verify/seller`-এ “Become a seller” CTA; seller থাকলে existing dashboard CTA থাকবে।
   - `web/src/app/[locale]/seller/page.tsx`: non-seller branch-এর ভুল “post a listing to become seller” flow বদলে seller verification CTA দেবে।
   - `web/messages/en.json` ও `web/messages/bn.json`: seller title/body, selfie label, seller-specific approved text ও নতুন CTA/note যোগ করবে; generic upload/consent strings reuse করবে।

5. **Verification**
   - `web/e2e/buyer-seller-flow.spec.ts`-এ authenticated seller-KYC E2E: তিনটি generated PNG upload, exact submission, pending status; rejection/refresh behavior route-mocked tests-এ cover করবে।
   - Web `typecheck`, `lint` ও targeted Playwright E2E চালাবো।
   - `/en/verify/seller` ও `/bn/verify/seller` manually smoke করবো; submit-এর পরে pending এবং approved session refresh যাচাই করবো।
   - কোনো commit নয়; buyer KYC ও `API_spec.md` অপরিবর্তিত।
