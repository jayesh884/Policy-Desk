-- Customer portal no longer uses email OTP (sign-in is policy number + DOB).
drop table if exists public.customer_otp_challenges;
