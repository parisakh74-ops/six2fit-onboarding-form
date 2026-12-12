/**
 * API names of the PRODUCTION Zoho CRM `Requests` module (read-only getFields, 2026-12-12, 180 fields; names only, no data).
 * In the Production environment the writer drops every mapped field that is not in this list: 51 structured copies exist only
 * in the CA Dev Sandbox. Nothing is lost: every answer stays in `submission.v1.json`, the PDF and Notion. Refresh this list
 * (and the test) if the PM decides to create those fields in Production.
 */
export const PRODUCTION_REQUESTS_FIELDS: ReadonlySet<string> = new Set([
  "Abdomen_circumference", "Additional_Remarks", "Age", "Alcohol1", "Alcohol_Type_Frequency", "Appetite_for_Food",
  "Assign_to_Head_of_Fitness", "Assign_to_Head_of_Nutrition", "Athletic_Background", "Batch_Triggered_At", "Body_Type", "Bone_Deformation",
  "Bowel_Movements_Day", "Breakfast_Routine", "Calf_circumference", "Calorie_Protein_Classification", "Calories_Calc", "Cellulite_3",
  "Cellulite_4", "Cellulite_Squeeze_test", "Chest_circumference", "Contact", "Contracted_State", "Cosmetic_Surgery1",
  "Cosmetic_Surgery_Location", "Crave_Sweet_Food_during_Menstrual_Period", "Created_By", "Created_Time", "Currency_Type", "Current_Supplements",
  "Current_Weight_Kg", "Cycle_Number", "Daily_Activities1", "Date_of_Meal_Plan", "Date_of_Training_Program", "Deal",
  "Deal_State", "Deformation_anywhere_on_Body", "Diet_Plan_Breakdown", "Digestion_Issues", "Disease_Special_Conditions", "Do_you_have_a_regular_menstrual_cycle",
  "Do_you_use_birth_control_pills", "Email", "Ever_Done_Hormone_Test", "Expectations", "Explain_Birth_Control_Medication", "Explain_Digestion_Issues",
  "Explain_Heart_Issues", "Explain_High_Blood_Cholesterol", "Explain_High_Blood_Viscosity", "Explain_Liver_Enzymes", "Explain_Pain_in_any_area_of_body", "Explain_Shortness_of_Breath",
  "Explain_Sweet_Foods", "Fasting_Duration", "Favorite_Beverages_and_Snacks", "Favorite_Food_s_Daily", "Finance_Confirm", "Fitness",
  "Fitness_Expert", "Fitness_Package_Prepared", "Fitness_Plan_Difficulty_Expert", "Fitness_Plan_Difficulty_QC", "Fitness_QC_Completed", "Fitness_Template_Manual",
  "Flexed_Arm_circumference", "Flexed_State", "Food_Allergies_Dislikes", "Food_Type_Preferences", "Form_Complete", "Form_Completion_Date",
  "Gift_First_Name", "Gift_Form_Link", "Goal", "Goal_Weight", "Goal_Weight_Kg", "Have_Heart_Related_Issues",
  "Head_of_Fitness_Complete", "Head_of_Nutrition_Complete", "Height_cm", "High_Blood_Cholesterol_Level", "High_blood_viscosity", "Hip_circumference",
  "Home_Equipment_List", "Hormonal_Medications", "Hormone_Medication", "Hours_Session", "IP", "Initial_Confrm",
  "Interested_in_Supplements", "Is_First_Request", "Is_Legacy_Data", "Is_New_Record_Created", "Keto_Duration", "Last_Activity_Time",
  "Legacy_Photo_Back", "Legacy_Photo_Front", "Legacy_Photo_Left", "Legacy_Photo_Right", "Legacy_Relaxed_State", "Liver_Enzymes",
  "Locked__s", "Main_Course_Routine", "Medical_docs_CT_scan_Ultrasound_Blood_test_etc", "Medication", "Medication_Type", "Midday_Snack_Routine",
  "Modified_By", "Modified_Time", "Name", "Name_Form", "Neck_circumference", "New_Unique_ID",
  "Notion_Request_ID", "Nutrition_Expert", "Nutrition_Formula", "Nutrition_Package_Prepared", "Nutrition_Plan_Difficulty_Expert", "Nutrition_Plan_Difficulty_QC",
  "Nutrition_QC_Completed", "Occupation", "Onboarding_PDF_URL", "Owner", "Paid_Amount", "Pain_Anywhere_in_Body",
  "Paleo_Duration", "Payment_Date", "Physical_Condition", "Product", "Product_Related_To", "Product_Release_Date",
  "Protein_Calc", "Rambadi_Email", "Rambadi_Password", "Rate_your_level_of_nervous_irritability", "Recommended_Supplements", "Record_Image",
  "Record_Status__s", "Red_Flag", "Red_Flag_Description", "Referred_by_friends_family", "Request_Product", "Request_Status",
  "Salt_usage", "Sex", "Sexual_Relationship", "Sexually_Active", "Shamsi_Completed_Date", "Shamsi_Month",
  "Shamsi_Release_Date", "Shamsi_Year", "Shoulder_Width", "Skin_Grab_test", "Sleep", "Smoke",
  "Smoking_Type_Frequency", "Special_Disease_Type_Description", "Stress", "Surgery1", "Surgery_Location", "Sweet_Tooth",
  "Tag", "Thigh_circumference", "Time_Zone", "Type_Amount_of_Supplements", "Type_of_vegetarian_diet", "Typical_Body_Temperature",
  "Unsubscribed_Mode", "Unsubscribed_Time", "Variations", "Water", "What_Kind_Of_Diet_Routines_Have_You_Tried_Before", "Workout_Location",
  "Workout_Session", "Workouts_week", "Wrist_circumference", "id", "shortness_of_breath_or_asthma", "uniqueformkey",
]);
