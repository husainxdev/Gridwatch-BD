import { publicMetadata } from "../site-metadata";
import Weather from "../../src/Weather";
export default Weather;
export const generateMetadata = () =>
  publicMetadata(
    "/weather",
    [
      "সিলেটের আবহাওয়া",
      "সিলেটে আগামী ২৪ ঘণ্টায় বৃষ্টি ও বজ্রঝড়ের পূর্বাভাস দেখুন।",
    ],
    [
      "Sylhet weather",
      "Hourly rain and thunderstorm forecasts for Sylhet over the next 24 hours.",
    ],
  );
