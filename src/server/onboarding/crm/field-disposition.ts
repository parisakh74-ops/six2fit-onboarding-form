/**
 * What happens to every Onboarding answer key on its way to the CRM `Requests` module.
 *
 * Every answer ALWAYS survives completely in the raw submission snapshot (`rawDocument`). This table only says whether a
 * key is ADDITIONALLY copied into a structured Requests field, and why not when it is not:
 *   direct     value copied unchanged (validated for type and length) into a semantically identical field
 *   derived    recoded, combined or reformatted into a structured field (the rule lives in `buildRequestsRecord`)
 *   snapshot   raw snapshot only; no structured target is needed
 *   attachment file: only its metadata (name, type, size, SHA-256, sink reference) is stored; bytes never go to the CRM here
 *   decision   a candidate field exists but the match is ambiguous (wrong-twin risk, differing codes/units, unclear meaning);
 *              NOT written until the Product Manager approves a target
 * Reviewed against the CA Dev Sandbox Requests metadata (2026-10-17) and the form labels in `steps.tsx`.
 * 2026-12-08: all former `decision` keys resolved by the PM (CRM repo `changes/proposed/ONBOARDING-FIELD-DECISIONS-001.md`).
 */
export type Disposition = "direct" | "derived" | "snapshot" | "attachment" | "decision";

export const FIELD_DISPOSITION: Record<string, { d: Disposition; target?: string; note?: string }> = {
  // --- identity / profile (ON)
  "ON-01": { d: "direct", target: "Name_Form" },
  "ON-02": { d: "direct", target: "Date_of_Birth" },
  "ON-03": { d: "derived", target: "Sex", note: "female/male -> picklist actual value" },
  "ON-04": { d: "direct", target: "Country_of_Residence", note: "ISO 3166-1 alpha-2 code" },
  "ON-05": { d: "direct", target: "City_of_Residence" },
  "ON-06.cc": { d: "derived", target: "Phone", note: "dial code + national number" },
  "ON-06.iso": { d: "snapshot" },
  "ON-06.n": { d: "derived", target: "Phone" },
  "ON-07": { d: "direct", target: "Email" },
  "ON-08": { d: "direct", target: "Height_cm" },
  "ON-09.kg": { d: "direct", target: "Current_Weight_Kg" },
  "ON-10": { d: "direct", target: "Pre_Pregnancy_Weight_Kg" },
  "ON-11": { d: "derived", target: "Goal", note: "recomp has no picklist value: omitted, kept in the snapshot" },
  "ON-12.kg": { d: "direct", target: "Goal_Weight" },
  "ON-12.unsure": { d: "snapshot" },
  "ON-13": { d: "derived", target: "Daily_Activities1", note: "picklist ACTUAL values (Option 1..3, Very Active)" },
  "ON-15.sleep": { d: "derived", target: "Sleep", note: "bed + wake time in one line" },
  "ON-15.wake": { d: "derived", target: "Sleep" },
  "ON-17": { d: "derived", target: "Sleep_Quality", note: "form code stored as text" },
  "ON-18": { d: "derived", target: "Stress_Level_0_10", note: "integer 0..10" },
  "ON-19": { d: "derived", target: "Smoke", note: "yes/no -> boolean" },
  "ON-19.detail": { d: "direct", target: "Smoking_Type_Frequency" },
  "ON-20": { d: "derived", target: "Alcohol1", note: "any use -> true; wrong-twin risk with Alcohol_Type_Frequency avoided" },
  "ON-20.detail": { d: "direct", target: "Alcohol_Type_Frequency" },
  "ON-21": { d: "derived", target: "Menstrual_Status", note: "form code stored as text" },
  "ON-21.note": { d: "direct", target: "PMS_Notes" },
  "ON-027": { d: "derived", target: "Referred_by_friends_family", note: "only when yes: the referrer name" },
  "ON-027.name": { d: "derived", target: "Referred_by_friends_family" },
  "ON-027.phone": { d: "derived", target: "Referrer_Phone", note: "only when yes (PM 2026-12-16: D3 amended, the team needs it)" },
  // --- consent (CN)
  "CN-01": { d: "derived", target: "Information_Accuracy_Confirmed", note: "+ Information_Accuracy_At" },
  "CN-02": { d: "derived", target: "Health_Data_Consent", note: "+ Health_Consent_At" },
  "CN-03": { d: "derived", target: "Terms_Accepted", note: "+ Terms_Accepted_At" },
  // --- measurements / photos (MS)
  "MS-02": { d: "direct", target: "Abdomen_circumference" },
  "MS-03": { d: "direct", target: "Hip_circumference" },
  "MS-04": { d: "derived", target: "Body_Photo_Declined", note: "the only option is the decline" },
  "MS-04.ack": { d: "derived", target: "Body_Photo_Decline_Acknowledged" },
  "MS-05.front": { d: "attachment" },
  "MS-05.back": { d: "attachment" },
  "MS-05.side": { d: "attachment" },
  "MS-05.side_forward": { d: "attachment" },
  "MS-06.consent": { d: "snapshot", note: "photo consent has no Requests field" },
  "MS-06.photo": { d: "attachment" },
  "MS-07.neck": { d: "direct", target: "Neck_circumference" },
  "MS-07.shoulder": { d: "direct", target: "Shoulder_Width" },
  "MS-07.chest": { d: "direct", target: "Chest_circumference" },
  "MS-07.arm_flexed": { d: "direct", target: "Flexed_Arm_circumference" },
  "MS-07.arm_relaxed": { d: "direct", target: "Relaxed_Arm_circumference" },
  "MS-07.thigh": { d: "direct", target: "Thigh_circumference" },
  "MS-07.calf": { d: "direct", target: "Calf_circumference" },
  "MS-07.wrist": { d: "direct", target: "Wrist_circumference" },
  // --- health (HL)
  "HL-02": { d: "derived", target: "Disease_Special_Conditions", note: "any condition -> true; + Special_Disease_Type_Description (Persian labels)" },
  "HL-03a": { d: "derived", target: "Pregnancy_Breastfeeding_Status", note: "form code stored as text" },
  "HL-03b": { d: "derived", target: "Breastfeeding_Age_Range", note: "form code stored as text" },
  "HL-04": { d: "derived", target: "Medication", note: "+ Hormonal_Medications (hormonal or contraceptive)" },
  "HL-05": { d: "derived", target: "Current_Supplements", note: "regular/sometimes -> true" },
  "HL-05.dose": { d: "derived", target: "Type_Amount_of_Supplements" },
  "HL-05.name": { d: "derived", target: "Type_Amount_of_Supplements", note: "name - dose - time - reason" },
  "HL-05.reason": { d: "derived", target: "Type_Amount_of_Supplements" },
  "HL-05.time": { d: "derived", target: "Type_Amount_of_Supplements" },
  "HL-06": { d: "derived", target: "Weight_Loss_Medication_Status", note: "form code stored as text" },
  "HL-06.name": { d: "direct", target: "Weight_Loss_Medication_Details" },
  "HL-07": { d: "derived", target: "Cosmetic_Surgery1", note: "+ Cosmetic_Surgery_Location (Persian labels)" },
  "HL-08": { d: "derived", target: "Surgery1", note: "yes/no -> boolean" },
  "HL-08.area": { d: "derived", target: "Surgery_Location", note: "area - type - when" },
  "HL-08.type": { d: "derived", target: "Surgery_Location" },
  "HL-08.when": { d: "derived", target: "Surgery_Location" },
  "HL-09": { d: "attachment", note: "medical document: not uploaded" },
  // --- nutrition (NU)
  "NU-01": { d: "derived", target: "Dietary_Pattern", note: "code, or 'other: <text>' when it fits 255 characters" },
  "NU-01.other": { d: "derived", target: "Dietary_Pattern" },
  "NU-02": { d: "derived", target: "Severe_Food_Reaction", note: "yes/no -> boolean" },
  "NU-03": { d: "derived", target: "Food_Allergy_Intolerance", note: "codes joined, plus the free text" },
  "NU-03.other": { d: "derived", target: "Food_Allergy_Intolerance" },
  "NU-04": { d: "direct", target: "Food_Dislikes" },
  "NU-05": { d: "derived", target: "Food_Type_Preferences", note: "any/iranian/intl -> No Preference/Persian Food/Western Food" },
  "NU-06.breakfast": { d: "direct", target: "Meal_Routine_Breakfast" },
  "NU-06.lunch": { d: "direct", target: "Meal_Routine_Lunch" },
  "NU-06.dinner": { d: "direct", target: "Meal_Routine_Dinner" },
  "NU-06.snacks": { d: "direct", target: "Meal_Routine_Snacks" },
  "NU-06.drinks": { d: "direct", target: "Meal_Routine_Drinks" },
  "NU-08": { d: "derived", target: "Fasting_Status", note: "form code stored as text" },
  "NU-08.start": { d: "derived", target: "Fasting_Eating_Window", note: "HH:MM-HH:MM when both are present" },
  "NU-08.end": { d: "derived", target: "Fasting_Eating_Window" },
  "NU-10": { d: "derived", target: "Restaurant_Frequency", note: "form code stored as text" },
  "NU-11": { d: "derived", target: "Has_Diet_History", note: "yes/no -> boolean" },
  "NU-11.detail": { d: "direct", target: "Diet_History_Results" },
  "NU-13": { d: "derived", target: "Daily_Water_Glasses", note: "form code stored as text" },
  "NU-14": { d: "direct", target: "Caffeine_Details" },
  "NU-15": { d: "derived", target: "GI_Symptoms_JSON", note: "symptoms plus the per-symptom frequency, as JSON" },
  "NU-16": { d: "direct", target: "GI_Food_Triggers" },
  "NU-17": { d: "derived", target: "Appetite_Level", note: "form code stored as text" },
  "NU-18": { d: "derived", target: "Eating_Control", note: "form code stored as text" },
  "NU-19": { d: "derived", target: "Diet_Barriers", note: "codes joined" },
  "NU-21": { d: "derived", target: "Supplement_Preference", note: "form code stored as text" },
  "NU-22": { d: "direct", target: "Nutrition_Notes" },
  // --- training (TR)
  "TR-01": { d: "derived", target: "Training_Capability", note: "option label - example (TR-02)" },
  "TR-02": { d: "derived", target: "Training_Capability" },
  "TR-03": { d: "derived", target: "Workouts_week", note: "new values 3 days..6+ days" },
  "TR-04": { d: "derived", target: "Hours_Session", note: "new values 1 hour..2+ hours" },
  "TR-05": { d: "derived", target: "Workout_Location", note: "gym_basic has no value: omitted, kept in the snapshot" },
  "TR-06": { d: "derived", target: "Home_Equipment_List", note: "form code -> picklist actual value (Loop Band, Bench, Step added)" },
  "TR-06.other_name": { d: "derived", target: "Additional_Remarks" },
  "TR-06.other_photo": { d: "attachment" },
  "TR-07": { d: "derived", target: "Additional_Remarks", note: "limitation segment; Requests has no free text/textarea slot left for a new field" },
  "TR-07.clinician": { d: "derived", target: "Additional_Remarks" },
  "TR-07.location": { d: "derived", target: "Additional_Remarks" },
  "TR-07.type": { d: "derived", target: "Additional_Remarks" },
  "TR-08": { d: "derived", target: "Pain_Anywhere_in_Body", note: "yes/no -> boolean" },
  "TR-08.effect": { d: "derived", target: "Explain_Pain_in_any_area_of_body" },
  "TR-08.location": { d: "derived", target: "Explain_Pain_in_any_area_of_body", note: "location - onset - effect" },
  "TR-08.onset": { d: "derived", target: "Explain_Pain_in_any_area_of_body" },
  "TR-08.severity": { d: "derived", target: "Pain_Intensity_0_10", note: "integer 0..10" },
  "TR-09": { d: "derived", target: "Additional_Remarks" },
};

/** Disposition of any answer key, including the dynamic families. `undefined` = not part of the form. */
export function dispositionOf(key: string): { d: Disposition; target?: string; note?: string } | undefined {
  if (Object.hasOwn(FIELD_DISPOSITION, key)) return FIELD_DISPOSITION[key];
  if (/^NU-15\.freq\.[a-z]+$/.test(key)) return { d: "derived", target: "GI_Symptoms_JSON" };
  if (/^HL-04\.[a-z]+\.(name|dose)$/.test(key)) return { d: "derived", target: "Medication_Type", note: "name - dose" };
  return undefined;
}
