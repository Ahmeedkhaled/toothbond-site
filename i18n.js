/* Tooth Bond — English / Arabic.
   One dictionary, used by the public page and by the staff area.
   Keys are the English text itself, so the pages can stay written in English and
   are translated on the way to the screen. */
(function () {
  'use strict';

  var KEY = 'tb_lang';

  var AR = {
    /* ---------- navigation and shell ---------- */
    "Skip to content": "تخطَّ إلى المحتوى",
    "Services": "الخدمات",
    "Your dentist": "طبيبتك",
    "Your visit": "زيارتك",
    "Work": "أعمالنا",
    "Location": "العنوان",
    "Book an appointment": "احجز موعدًا",
    "Book": "احجز",
    "Staff sign in": "دخول فريق العمل",
    "Back to the website": "العودة إلى الموقع",

    /* ---------- hero ---------- */
    "Alexandria, Egypt": "الإسكندرية، مصر",
    "Veneers, whitening and implants, planned tooth by tooth.": "فينير وتبييض وزرعات، بخطة لكل سنّة.",
    "Tooth Bond is a cosmetic and restorative dental clinic in Alexandria. Every case starts with photographs, an examination and a written plan, so you know what will happen, how long it takes and what it costs before anything begins.": "توث بوند عيادة أسنان تجميلية وترميمية في الإسكندرية. كل حالة تبدأ بصور وفحص وخطة مكتوبة، لتعرف ما سيحدث وكم يستغرق وكم يكلّف قبل أن يبدأ أي شيء.",
    "Call the clinic": "اتصل بالعيادة",
    "Same-day whitening": "تبييض في نفس اليوم",
    "Minimally invasive veneers": "فينير بأقل تدخل ممكن",
    "Implant and gum care": "زرعات وعناية باللثة",
    "Every tooth is charted and photographed on its own, so the plan can be as small as the case allows.": "كل سنّة تُرسم وتُصوَّر على حدة، فتكون الخطة أصغر ما تسمح به الحالة.",
    "Plan first": "الخطة أولًا",
    "Options and cost in writing": "الخيارات والتكلفة مكتوبة",
    "Photographs and a scan": "صور وأشعة",
    "Before any preparation": "قبل أي تحضير",

    /* ---------- facts strip ---------- */
    "Where": "المكان",
    "Al-Azarita, Alexandria": "الأزاريطة، الإسكندرية",
    "Reservations": "الحجز",
    "Cases posted": "حالات منشورة",
    "Languages": "اللغات",
    "Arabic and English": "العربية والإنجليزية",

    /* ---------- services ---------- */
    "What we do": "ما نقدّمه",
    "Seven treatments, done properly, in one clinic.": "سبعة علاجات، تُنفَّذ باتقان، في عيادة واحدة.",
    "When most of the mouth needs work, it is planned as one case and staged in the right order, rather than tooth by tooth.": "حين يحتاج معظم الفم إلى علاج، تُخطَّط الحالة كحالة واحدة وتُنفَّذ بالترتيب الصحيح، لا سنًّا بسنّ.",
    "One plan for the whole mouth": "خطة واحدة للفم بالكامل",
    "Staged in the order that protects the teeth": "مُرحَّلة بالترتيب الذي يحمي الأسنان",
    "Reviewed at each stage": "متابعة في كل مرحلة",
    "Most patients arrive for one thing and leave with a plan for the whole mouth. These are the treatments we carry out here, start to finish, without sending you to a second clinic for the next step.": "معظم المرضى يأتون لسبب واحد ويخرجون بخطة للفم كله. هذه هي العلاجات التي ننفّذها هنا من البداية إلى النهاية، دون تحويلك إلى عيادة أخرى للخطوة التالية.",
    "Porcelain and indirect veneers": "فينير البورسلين والفينير غير المباشر",
    "Prepared as conservatively as the result allows, with a mock-up you see and approve before any tooth is touched.": "يُحضَّر بأقل قدر ممكن من برد السن، مع نموذج تجريبي تراه وتوافق عليه قبل أن يُلمس أي سنّة.",
    "Smile design with photographs": "تصميم الابتسامة بالصور",
    "Mock-up before preparation": "نموذج تجريبي قبل التحضير",
    "Shade matched to your face": "درجة اللون مطابقة لملامح وجهك",
    "Composite bonding and composite veneers": "الترميم التجميلي وفينير الكومبوزيت",
    "Built by hand, layer by layer, in a single visit. Nothing is removed that does not need to be, and repairs stay possible.": "يُبنى باليد، طبقة فوق طبقة، في زيارة واحدة. لا يُزال من السن إلا ما يجب إزالته، ويبقى إصلاحه ممكنًا في أي وقت.",
    "Single visit": "زيارة واحدة",
    "Reversible in most cases": "قابل للتراجع في معظم الحالات",
    "Repairable if it chips": "قابل للإصلاح إذا تكسّر",
    "Teeth whitening": "تبييض الأسنان",
    "In-clinic whitening with a result you see the same day, plus trays to keep the shade where you want it afterwards.": "تبييض في العيادة بنتيجة تراها في اليوم نفسه، مع قوالب تحافظ على الدرجة بعد ذلك.",
    "Same-day result": "نتيجة في نفس اليوم",
    "Gum protection during the session": "حماية اللثة خلال الجلسة",
    "Home trays to maintain": "قوالب منزلية للمحافظة على النتيجة",
    "Dental implants": "زراعة الأسنان",
    "Placed and restored here, with the crown shaped to match the teeth around it rather than to a standard mould.": "تُزرع وتُركَّب هنا، والتاج يُشكَّل ليطابق الأسنان المجاورة لا قالبًا جاهزًا.",
    "Assessment with a scan": "تقييم بالأشعة",
    "Placed and restored in-house": "الزراعة والتركيب في العيادة",
    "Reviewed while it heals": "متابعة أثناء الالتئام",
    "Gum and periodontal care": "علاج وعناية باللثة",
    "Gum health comes first when it decides the result. Treatment, contouring and follow-up, before cosmetic work starts.": "صحة اللثة تأتي أولًا عندما تكون هي الفاصل في النتيجة. علاج وتشكيل ومتابعة قبل أن يبدأ أي عمل تجميلي.",
    "Gum assessment at consultation": "تقييم اللثة في الاستشارة",
    "Gingivectomy and contouring": "إزالة وتشكيل اللثة",
    "Maintenance appointments": "مواعيد متابعة دورية",
    "Root canals and restorations": "علاج العصب والحشوات",
    "The root treatment and the final filling or crown are planned together, so the tooth is finished rather than left open.": "علاج العصب والحشو أو التاج النهائي يُخطَّطان معًا، فيكتمل السن ولا يُترك مفتوحًا.",
    "Endodontic treatment": "علاج داخلي للعصب",
    "Final restoration planned at the start": "الترميم النهائي يُخطَّط من البداية",
    "Reviewed after it settles": "مراجعة بعد أن يستقر",

    /* ---------- dentist ---------- */
    "Portrait photo slot": "مكان الصورة الشخصية",
    "Dr. Ebtehal Hassan": "د. ابتهال حسن",
    "Dentist at Tooth Bond Dental Clinic": "طبيبة الأسنان في توث بوند",
    "Dr. Ebtehal Hassan's signature": "توقيع د. ابتهال حسن",
    "She sees patients at the clinic in Al-Azarita, Alexandria.": "تستقبل المرضى في العيادة في الأزاريطة، الإسكندرية.",
    "Perio, implant, biomimetic and cosmetic dentist": "أخصائية لثة وزراعة وترميم تجميلي",
    "Ebtehal works across three areas that usually get split between clinics: the gums, the implant and the cosmetic result. In practice that means a case can be assessed, treated and finished here, in the order that protects the tooth, rather than in the order that is quickest.": "تعمل ابتهال في ثلاثة مجالات غالبًا ما تتوزع بين عيادات مختلفة: اللثة، والزرعة، والنتيجة التجميلية. عمليًا يعني ذلك أن الحالة تُقيَّم وتُعالَج وتُنهى هنا، بالترتيب الذي يحمي السن وليس بالترتيب الأسرع.",
    "Her cases in the clinic's own posts run from gum contouring before veneers to composite bonding in a single visit, and she photographs each stage so the patient can see what changed.": "حالاتها في منشورات العيادة تمتد من تشكيل اللثة قبل الفينير إلى الترميم التجميلي في زيارة واحدة، وتصوّر كل مرحلة ليرى المريض ما تغيّر.",
    "Periodontics": "علاج اللثة",
    "Whitening": "التبييض",
    "Composite in one visit": "حشو ليزر تجميلي في جلسة واحدة",
    "Book with Dr. Ebtehal": "احجز مع د. ابتهال",

    /* ---------- why patients come back ---------- */
    "Why patients come back": "لماذا يعود المرضى",
    "The plan comes before the drill.": "الخطة قبل المثقاب.",
    "You see the plan first": "ترى الخطة أولًا",
    "Photographs, a scan where it matters, the options and the cost, written down before treatment starts.": "صور، وأشعة حين تلزم، والخيارات والتكلفة، مكتوبة قبل أن يبدأ العلاج.",
    "As little tooth removed as possible": "أقل قدر ممكن من برد السن",
    "Where a composite or a smaller preparation gives the same result, that is what we do.": "حين يعطي الكومبوزيت أو تحضير أصغر النتيجة نفسها، فهذا ما نفعله.",
    "One clinic, start to finish": "عيادة واحدة من البداية للنهاية",
    "The assessment, the treatment and the follow-up happen in the same place, with the same notes.": "التقييم والعلاج والمتابعة في المكان نفسه وبالملاحظات نفسها.",
    "Explained in Arabic or English": "الشرح بالعربية أو الإنجليزية",
    "Ask for the plan and the aftercare in whichever language is clearer for you.": "اطلب الخطة والتعليمات باللغة الأوضح لك.",

    /* ---------- visit ---------- */
    "Four steps, and you know where you are in all of them.": "أربع خطوات، وتعرف أين أنت في كل منها.",
    "Message or call": "رسالة أو اتصال",
    "Tell us what bothers you and when you can come. If you have a photograph of the tooth, send it, it saves a visit.": "أخبرنا بما يزعجك ومتى تستطيع الحضور. وإن كانت لديك صورة للسنّة فأرسلها، فهي توفّر زيارة.",
    "Consultation": "الاستشارة",
    "Photographs, an examination and, when the case needs it, a scan. No treatment on this visit unless you ask for it.": "صور وفحص، وأشعة إذا احتاجت الحالة. لا علاج في هذه الزيارة إلا إذا طلبته.",
    "Your plan": "خطتك",
    "Options, how long each one takes, and what it costs. You take it away, and nothing begins until you say so.": "الخيارات، ومدة كل منها، وتكلفته. تأخذها معك، ولا يبدأ شيء حتى توافق.",
    "Treatment and follow-up": "العلاج والمتابعة",
    "We finish the tooth, then check it. Whitening and small repairs are usually done in a single visit.": "نُنهي السنّة ثم نتابعها. التبييض والإصلاحات الصغيرة تُنجَز عادة في زيارة واحدة.",

    /* ---------- work ---------- */
    "Selected work": "أعمال مختارة",
    "Cases from the clinic.": "حالات من العيادة.",
    "The clinic photographs each case before and after treatment. New ones are added here as they finish.": "تصوّر العيادة كل حالة قبل العلاج وبعده. تُضاف حالات جديدة هنا حالما تنتهي.",
    "Implant": "زراعة",
    "Case photographs": "صور الحالات",
    "e-max partial crowns": "تركيبات سيراميك e-max الجزئية",
    "Fiber-reinforced composite": "حشو ليزر مدعم بفايبر",
    "Complete rehabilitation": "حالة إعادة تأهيل كامل",
    "Before / after": "قبل / بعد",
    "Indirect veneers after orthodontics": "فينير غير مباشر بعد تقويم الأسنان",
    "Gum contouring first, then guided preparation": "تشكيل اللثة أولًا ثم تحضير موجَّه",
    "Composite veneers, one visit": "فينير كومبوزيت في زيارة واحدة",
    "Built up by hand, no tooth removed": "مبني باليد دون برد السن",
    "In-clinic whitening": "تبييض في العيادة",
    "Same-day result, trays to maintain": "نتيجة في نفس اليوم وقوالب للمحافظة عليها",
    "Case photographs are only shown with the patient's permission. More are posted as they finish on": "لا تُنشر صور الحالات إلا بإذن المريض. ويُنشر المزيد فور الانتهاء على",

    /* ---------- location ---------- */
    "Finding us": "كيف تجدنا",
    "In Alexandria, and easy to reach.": "في الإسكندرية، وسهلة الوصول.",
    "Address": "العنوان",
    "37 Omar Lotfy Street, Al-Azarita": "37 شارع عمر لطفي، الأزاريطة",
    "On the tram line, first floor, administrative entrance, apartment 7, Alexandria": "على خط الترام، الدور الأول، المدخل الإداري، شقة 7، الإسكندرية",
    "Open in Maps": "افتح في الخرائط",
    "Opening hours": "ساعات العمل",
    "By appointment": "بالمواعيد",
    "Open daily, 11 am to 12 midnight": "يوميًا من 11 صباحًا حتى 12 منتصف الليل",
    "Message us and we will give you the earliest time.": "راسلنا وسنحدد لك أقرب موعد.",
    "Message us for the earliest time this week.": "راسلنا لمعرفة أقرب موعد هذا الأسبوع.",
    "Appointments are scheduled, so walk-ins may wait.": "المواعيد بالحجز، لذا قد ينتظر من يحضر دون موعد.",
    "Talk to us": "تواصل معنا",
    "WhatsApp": "واتساب",
    "Instagram": "إنستجرام",
    "Reservations number, from the clinic's own profile.": "رقم الحجز من حساب العيادة نفسه.",

    /* ---------- booking ---------- */
    "Request an appointment.": "اطلب موعدًا.",
    "Send us your name, number and what you need. We reply by phone or WhatsApp with the earliest time that fits, usually the same day. Nothing is booked until you hear back from us.": "أرسل لنا اسمك ورقمك وما تحتاجه. نرد بالهاتف أو واتساب بأقرب وقت مناسب، غالبًا في اليوم نفسه. لا يُحجز شيء حتى يصلك ردّنا.",
    "One consultation, then a written plan": "استشارة واحدة ثم خطة مكتوبة",
    "Arabic or English, whichever you prefer": "العربية أو الإنجليزية، كما تفضّل",
    "Tell us if it hurts, we keep slots for that": "أخبرنا إن كان هناك ألم، فنحتفظ بمواعيد لذلك",
    "Prefer to talk?": "تفضّل الكلام؟",
    "Full name": "الاسم بالكامل",
    "Your name": "اسمك",
    "Phone number": "رقم الهاتف",
    "What do you need?": "ما الذي تحتاجه؟",
    "Choose a treatment": "اختر العلاج",
    "Veneers": "فينير",
    "Veneers, in three stages": "فينير على ثلاث مراحل",
    "Diastema closure in one visit": "قفل الفراغات بحشو كمبوزت في جلسة واحدة",
    "Fiber-reinforced composite, before and after": "حشو ليزر مدعم بفايبر، قبل وبعد",
    "Fiber-reinforced composite, in three stages": "حشو كمبوزت مدعم بفايبر على ثلاث مراحل",
    "Composite bonding": "ترميم تجميلي",
    "Gum treatment": "علاج لثة",
    "Root canal or filling": "عصب أو حشو",
    "Not sure, I need a check-up": "لست متأكدًا، أريد فحصًا",
    "Preferred day": "اليوم المفضل",
    "Preferred time": "الوقت المفضل",
    "Any time": "أي وقت",
    "Morning": "صباحًا",
    "Afternoon": "بعد الظهر",
    "Evening": "مساءً",
    "Anything we should know?": "هل هناك ما يجب أن نعرفه؟",
    "optional": "اختياري",
    "Request appointment": "اطلب الموعد",
    "Pressing the button opens WhatsApp with your details already written. Send the message there and we reply with a time. Nothing is booked until you hear back. If WhatsApp will not open, call": "الضغط على الزر يفتح واتساب وبياناتك مكتوبة بالفعل. أرسل الرسالة من هناك ونرد عليك بموعد. لا يُحجز شيء حتى يصلك ردّنا. وإن لم يُفتح واتساب، اتصل على",
    "Your request has been sent": "تم إرسال طلبك",
    "WhatsApp should have opened in a new tab with your details already written. Press send there so we can reach you.": "كان يجب أن يُفتح واتساب في نافذة جديدة وبياناتك مكتوبة بالفعل. اضغط إرسال هناك حتى نتمكن من الوصول إليك.",
    "Send on WhatsApp": "أرسل على واتساب",
    "Call instead": "اتصل بدلًا من ذلك",
    "What happens next": "ما يحدث بعد ذلك",
    "Your request is in the clinic's booking list, so it is not lost even if WhatsApp does not open.": "طلبك مسجَّل في قائمة حجز العيادة، فلن يضيع حتى لو لم يُفتح واتساب.",
    "We check the diary and reply with a time, usually the same day.": "نراجع المواعيد ونرد عليك بوقت، غالبًا في اليوم نفسه.",
    "You confirm, and the slot is yours.": "تؤكد الحجز، فيصبح الموعد لك.",
    "Send another request": "أرسل طلبًا آخر",
    "Edit the request": "عدّل الطلب",
    "Your browser blocked the WhatsApp window. Tap Send on WhatsApp below, or call ": "منع المتصفح نافذة واتساب. اضغط إرسال على واتساب بالأسفل، أو اتصل على ",
    "WhatsApp should have opened in a new tab with your details written. Press send there, and we reply with a time.": "كان يجب أن يُفتح واتساب في نافذة جديدة وبياناتك مكتوبة. اضغط إرسال هناك ونرد عليك بموعد.",

    /* ---------- footer ---------- */
    "Cosmetic and restorative dentistry in Alexandria, Egypt.": "طب أسنان تجميلي وترميمي في الإسكندرية، مصر.",
    "Treatments": "العلاجات",
    "Gum care": "عناية باللثة",
    "Clinic": "العيادة",
    "Contact": "التواصل",
    "Tooth Bond Clinic. All rights reserved.": "عيادة توث بوند. جميع الحقوق محفوظة.",
    "Information on this site is general and does not replace an examination.": "المعلومات في هذا الموقع عامة ولا تُغني عن الفحص.",

    /* ---------- staff area ---------- */
    "Staff area": "منطقة فريق العمل",
    "Sign in": "تسجيل الدخول",
    "Bookings, attendance and the month view. Staff only.": "الحجوزات والحضور وحساب الشهر. لفريق العمل فقط.",
    "Login name": "اسم الدخول",
    "your name": "اسمك",
    "password": "كلمة المرور",
    "Patients book on the clinic website.": "المرضى يحجزون من موقع العيادة.",
    "Sign out": "تسجيل الخروج",
    "Bookings": "الحجوزات",
    "My day": "يومي",
    "Every request from the website lands here.": "كل طلب من الموقع يصل هنا.",
    "New": "جديد",
    "Confirmed": "مؤكد",
    "Seen": "تم الاطلاع",
    "Cancelled": "ملغي",
    "All": "الكل",
    "Nothing here yet": "لا يوجد شيء بعد",
    "New booking requests will appear the moment a patient sends the form.": "ستظهر طلبات الحجز الجديدة لحظة إرسال المريض للنموذج.",
    "No bookings in this list.": "لا حجوزات في هذه القائمة.",
    "Received": "استُلم",
    "just now": "الآن",
    "Phone": "الهاتف",
    "Needs": "يحتاج",
    "Wants": "يرغب في",
    "Check-up": "فحص",
    "Call": "اتصال",
    "Confirm": "تأكيد",
    "Mark seen": "تم الاطلاع",
    "Cancel": "إلغاء",
    "Booking confirmed.": "تم تأكيد الحجز.",
    "Booking marked as seen.": "تم وسم الحجز كمُطّلع عليه.",
    "Booking cancelled.": "تم إلغاء الحجز.",
    "This account has no access": "هذا الحساب ليس لديه صلاحية",
    "Ask the doctor to add you to the clinic, then sign in again.": "اطلب من الطبيبة إضافتك إلى العيادة ثم سجّل الدخول مرة أخرى.",
    "Wrong login name or password.": "اسم الدخول أو كلمة المرور غير صحيحة.",
    "Write your login name and password.": "اكتب اسم الدخول وكلمة المرور.",
    "Please sign in again.": "سجّل الدخول مرة أخرى من فضلك.",
    "Your session ended. Please sign in again.": "انتهت الجلسة. سجّل الدخول مرة أخرى.",
    "Signing in…": "جارٍ تسجيل الدخول…",

    "your shift starts {time}": "بداية ورديتك {time}",
    "You supervise. Your own hours are not recorded.": "أنت تشرفين. ساعاتك لا تُسجَّل.",
    "I have arrived": "حضرت",
    "Record the time you came in": "سجّل وقت حضورك",
    "I am leaving": "أنا منصرف",
    "Record the time you go home": "سجّل وقت انصرافك",
    "I am absent today": "أنا غائب اليوم",
    "Mark the day as not worked": "سجّل اليوم كغياب",
    "Recorded": "تم التسجيل",
    "Not marked yet": "لم يُسجَّل بعد",
    "Marked absent today": "مسجَّل غياب اليوم",
    "Here since {time}": "حاضر منذ {time}",
    "Left at {time}": "انصرف الساعة {time}",
    "Came {time}": "حضر {time}",
    "left {time}": "انصرف {time}",
    "On time": "في الموعد",
    "Nothing recorded today": "لا شيء مسجَّل اليوم",
    "Late by {n} min": "متأخر {n} دقيقة",
    "{n} min late": "تأخير {n} دقيقة",
    "Times are stamped by the clinic system the moment you press. If you press by mistake, press the right button again.": "الوقت يسجّله نظام العيادة لحظة الضغط. وإن ضغطت بالخطأ، اضغط الزر الصحيح مرة أخرى.",
    "Today in the clinic": "اليوم في العيادة",
    "Here": "حاضر",
    "Absent": "غائب",
    "Not marked": "لم يُسجَّل",
    "Team": "الفريق",
    "waiting": "بالانتظار",
    "present": "حاضر",
    "absent": "غائب",
    "No assistants yet.": "لا مساعدين بعد.",
    "Arrived at {time}": "حضرت الساعة {time}",
    "Leaving at {time}": "انصراف الساعة {time}",
    "Marked absent for today.": "تم تسجيل الغياب لليوم.",

    "Days present": "أيام الحضور",
    "Days absent": "أيام الغياب",
    "Times late": "مرات التأخير",
    "Minutes late": "دقائق التأخير",
    "Deduction this month": "الخصم هذا الشهر",
    "No deduction rules set for this person yet.": "لا توجد قواعد خصم لهذا الشخص بعد.",
    "Nothing to deduct.": "لا يوجد ما يُخصم.",
    "Doctor": "طبيبة",
    "Assistant": "مساعد",
    "shift {time}": "وردية {time}",
    "Deduction rules are not set for {names}. Open Team, choose the person, and add the late and absence rates.": "قواعد الخصم غير محددة لـ {names}. افتح الفريق، اختر الشخص، وأضف قيمة التأخير والغياب.",
    "Present": "حاضر",
    "Late {n} min": "تأخير {n} دقيقة",
    "working days": "أيام العمل",
    "Month": "الشهر",
    "min": "دقيقة",

    "Who can sign in, and the rules for pay.": "من يستطيع الدخول، وقواعد الخصم.",
    "Add person": "إضافة شخص",
    "Login": "الدخول",
    "Shift": "الوردية",
    "Grace": "فترة السماح",
    "Late": "تأخير",
    "Absent pay": "خصم الغياب",
    "Edit rules": "تعديل القواعد",
    "New password": "كلمة مرور جديدة",
    "Remove": "إزالة",
    "Allow back in": "السماح بالدخول مرة أخرى",
    "Doctor · full access": "طبيبة · صلاحية كاملة",
    "Assistant · shift {time}": "مساعد · وردية {time}",
    "removed, cannot sign in": "مُزال، لا يستطيع الدخول",
    "(you)": "(أنت)",
    "Clinic rules": "قواعد العيادة",
    "Working days (counted in the month view)": "أيام العمل (تُحسب في حساب الشهر)",
    "Currency": "العملة",
    "Save clinic rules": "حفظ قواعد العيادة",
    "Saved.": "تم الحفظ.",
    "Removed.": "تمت الإزالة.",
    "Allowed back in.": "تم السماح بالدخول.",
    "Password changed.": "تم تغيير كلمة المرور.",
    "Added. Give them the login name and password.": "تمت الإضافة. أعطهم اسم الدخول وكلمة المرور.",
    "Remove {name}?\n\nThey will not be able to sign in any more. Their past attendance stays in the records, and you can let them back in here later.": "إزالة {name}؟\n\nلن يستطيعوا الدخول بعد الآن. سيبقى سجل حضورهم محفوظًا، ويمكنك السماح لهم بالدخول من هنا لاحقًا.",

    "Add a person": "إضافة شخص",
    "They sign in with this login name and password. No email needed.": "يدخلون باسم الدخول وكلمة المرور هذه. لا حاجة لبريد إلكتروني.",
    "Full name": "الاسم بالكامل",
    "First password": "كلمة المرور الأولى",
    "Role": "الدور",
    "Doctor (full access)": "طبيبة (صلاحية كاملة)",
    "Shift starts": "بداية الوردية",
    "Grace (minutes)": "فترة السماح (دقائق)",
    "Late deduction per minute": "خصم التأخير للدقيقة",
    "Absence deduction per day": "خصم الغياب لليوم",
    "Minutes inside the grace period are not counted as late. Leave a rate at 0 if you do not deduct for it.": "الدقائق داخل فترة السماح لا تُحسب تأخيرًا. اترك القيمة 0 إن لم تخصم عليها.",
    "Save": "حفظ",
    "Save password": "حفظ كلمة المرور",
    "Change password": "تغيير كلمة المرور",
    "Close": "إغلاق",
    "Change your own password here whenever you like.": "غيّر كلمة مرورك من هنا في أي وقت.",
    "Signed in as {name}.": "مسجَّل الدخول باسم {name}.",
    "For {name}. Tell them the new one after you save.": "لـ {name}. أخبرهم بكلمة المرور الجديدة بعد الحفظ.",
    "Shift and deduction rules for this person.": "الوردية وقواعد الخصم لهذا الشخص.",
    "Use at least 6 characters.": "استخدم 6 أحرف على الأقل.",
    "at least 6 characters": "6 أحرف على الأقل",
    "Sara Ahmed": "سارة أحمد",
    "This account has no access to the clinic.": "هذا الحساب ليس لديه صلاحية على العيادة.",
    "English": "English",
    "Arabic": "العربية",

    "{n} min ago": "منذ {n} دقيقة",
    "{n} hour ago": "منذ ساعة",
    "{n} hours ago": "منذ {n} ساعات",
    "{n} day ago": "منذ يوم",
    "{n} days ago": "منذ {n} أيام",
    "Sun": "الأحد",
    "Mon": "الاثنين",
    "Tue": "الثلاثاء",
    "Wed": "الأربعاء",
    "Thu": "الخميس",
    "Fri": "الجمعة",
    "Sat": "السبت",
    "new": "جديد",
    "confirmed": "مؤكد",
    "seen": "تم الاطلاع",
    "cancelled": "ملغي",
    "{n} min late": "تأخير {n} دقيقة",
    "Name": "الاسم",
    "Treatment": "العلاج",
    "Notes": "ملاحظات",
    "Hello Tooth Bond Clinic, I would like to request an appointment.": "مرحبًا عيادة توث بوند، أريد طلب موعد.",
    "My request has been received and I am waiting for a time to be confirmed.": "تم استلام طلبي وأنتظر تأكيد الموعد.",
    "Thank you, {name}. We have your request for {treatment} on {day} ({time}). It is waiting for a time to be confirmed, and we will reply on {phone}.": "شكرًا لك {name}. استلمنا طلبك لـ{treatment} يوم {day} ({time}). الطلب بانتظار تأكيد الموعد، وسنرد عليك على {phone}.",
    "Late pay": "خصم التأخير",
    "Absent pay": "خصم الغياب",
    "/min": "/دقيقة",
    "/day": "/يوم",
    "removed, cannot sign in": "مُزال، لا يستطيع الدخول",
    "{n} min late × {rate}": "{n} دقيقة تأخير × {rate}",
    "{n} day(s) × {rate}": "{n} يوم غياب × {rate}",
    "Assistants": "المساعدون",
    "Password": "كلمة المرور",
    "Implants": "زرعات",
    "Clinic day": "يوم العيادة",
    "Cases on each date. Tap a date to see the patients.": "الحالات في كل تاريخ. اضغط على التاريخ لرؤية المرضى.",
    "Add a case": "إضافة حالة",
    "Nothing recorded on this date.": "لا شيء مسجَّل في هذا التاريخ.",
    "Case": "حالة",
    "Record": "ملف",
    "Booking request": "طلب حجز",
    "Open a case": "فتح ملف",
    "New case": "حالة جديدة",
    "The record stays on the date you choose.": "يبقى الملف في التاريخ الذي تختاره.",
    "Date": "التاريخ",
    "The case": "الحالة",
    "Veneers on the upper front teeth": "فينير للأسنان الأمامية العلوية",
    "The problem they came with": "المشكلة التي جاء بها",
    "Photos": "الصور",
    "Add a photo": "إضافة صورة",
    "Uploading…": "جارٍ الرفع…",
    "The photo did not upload.": "لم تُرفع الصورة.",
    "Photo added.": "تمت إضافة الصورة.",
    "Change the request": "تعديل الطلب",
    "Confirm this booking": "تأكيد هذا الحجز",
    "The message is written. Send it to the patient on WhatsApp with one tap, then the booking is confirmed.": "الرسالة مكتوبة. أرسلها للمريض على واتساب بضغطة واحدة، ويصبح الحجز مؤكدًا.",
    "The time was changed, so the message says so.": "تم تغيير الموعد، والرسالة توضح ذلك.",
    "Send on WhatsApp and confirm": "أرسل على واتساب وأكّد",
    "Confirm without sending": "تأكيد بدون إرسال",
    "Delete": "حذف",
    "Edit": "تعديل",
    "Request deleted.": "تم حذف الطلب.",
    "Delete the request from {name} for good?": "حذف طلب {name} نهائيًا؟",
    "Request saved.": "تم حفظ الطلب.",
    "Hello {name}, your appointment at Tooth Bond is confirmed for {when}. Please reply if this works for you.": "مرحبًا {name}، تم تأكيد موعدك في توث بوند: {when}. من فضلك ردّ إن كان مناسبًا لك.",
    "Hello {name}, your appointment at Tooth Bond is confirmed for {when}. The time was changed from {was}. Please reply if this works for you.": "مرحبًا {name}، تم تأكيد موعدك في توث بوند: {when}. تم تغيير الموعد من {was}. من فضلك ردّ إن كان مناسبًا لك.",

    /* ---------- case archive ---------- */
    "Case archive": "أرشيف الحالات",
    "Archive": "الأرشيف",
    "Every case the clinic has seen, by day or by search.": "كل حالة مرّت على العيادة، باليوم أو بالبحث.",
    "Search by name or phone": "ابحث بالاسم أو رقم الهاتف",
    "{n} cases found": "{n} حالة موجودة",
    "No case matches that name or number.": "لا توجد حالة بهذا الاسم أو الرقم.",
    "All days": "كل الأيام",
    "No case on this date.": "لا توجد حالة في هذا التاريخ.",
    "Every case": "كل الحالات",
    "By day": "باليوم",
    "No cases yet.": "لا توجد حالات بعد.",
    "Days": "الأيام",
    "{n} cases": "{n} حالة",
    "{n} photos": "{n} صورة",
    "No photos": "لا صور",
    "Case": "حالة",
    "Choose a day": "اختر اليوم",
    "Today": "اليوم",
    "Tomorrow": "غدًا",
    "Yesterday": "أمس",

    /* ---------- the notice at the form ---------- */
    "Sending this form sends your request to the clinic right away. WhatsApp is a separate message you send after.": "إرسال هذا النموذج يوصل طلبك إلى العيادة فورًا. واتساب رسالة منفصلة ترسلها بعد ذلك.",
    "Your request is received, not yet confirmed. The clinic replies with a time.": "طلبك يصل إلى العيادة، ولم يُؤكَّد بعد. العيادة ترد عليك بموعد.",
    "Pain, a tooth that chipped, a previous treatment": "ألم، سنّة مكسورة، علاج سابق",
    "01X XXXX XXXX": "01X XXXX XXXX",
    /* ---------- roles, history, lock ---------- */
    "Reception": "استقبال",
    "Reception · bookings only": "استقبال · الحجوزات فقط",
    "Reception (bookings only)": "استقبال (الحجوزات فقط)",
    "History": "السجل",
    "Who did what, and when.": "من فعل ماذا، ومتى.",
    "No activity yet.": "لا نشاط بعد.",
    "Confirmed a request": "أكّد طلبًا",
    "Marked a request as seen": "وسم طلبًا كمُطّلع عليه",
    "Cancelled a request": "ألغى طلبًا",
    "Deleted a request": "حذف طلبًا",
    "Changed the time of a request": "غيّر موعد طلب",
    "Locked": "مقفل",
    "Enter your password to continue": "اكتب كلمة المرور للمتابعة",
    "Password": "كلمة المرور",
    "Unlock": "فتح",
    "Wrong password.": "كلمة المرور غير صحيحة.",
    "Sign out everywhere": "الخروج من كل الأجهزة",
    "Please write your name.": "اكتب اسمك من فضلك.",
    "Please write a phone number we can reach you on.": "اكتب رقم هاتف يمكننا الوصول إليه.",
    "Choose the treatment you need, or pick a check-up.": "اختر العلاج الذي تحتاجه، أو اختر فحصًا.",
    "Choose a day that suits you.": "اختر اليوم المناسب لك.",
    "That day has passed. Pick a day from today onwards.": "هذا اليوم مضى. اختر يومًا من اليوم فصاعدًا.",

    /* ---------- salaries ---------- */
    "Salary this month": "الراتب هذا الشهر",
    "{h} hours worked": "{h} ساعة عمل",
    "{h} h late": "تأخير {h} ساعة",
    "{h} h left early": "انصراف مبكر {h} ساعة",
    "Late arrivals": "ساعات التأخير",
    "Left early": "ساعات الانصراف المبكر",
    "what the month produced": "اللي الشهر ده أنتجه",
    "Nothing is deducted automatically. Any bonus or deduction is added by hand and stays in the history.": "مفيش أي خصم تلقائي. أي بونص أو خصم بتضيفه بإيدك ويفضل في السجل.",
    "Hours in a full month (a working day is this divided by 26)": "ساعات الشهر الكامل (يوم العمل = الرقم ÷ 26)",
    "exactly on target": "بالظبط على الهدف",
    "{n} hours above target": "زيادة {n} ساعة عن الهدف",
    "{n} hours short": "ناقص {n} ساعة",
    "{h} hours of {t}": "{h} ساعة من {t}",
    "{n} day(s) had no leaving time, counted at {h} hours": "{n} يوم من غير وقت انصراف، محسوب {h} ساعة",
    "Details": "التفاصيل",
    "The month is not over: {n} working day(s) left, {h} hours for the whole month.": "الشهر لسه مخلصش: فاضل {n} يوم عمل، والهدف {h} ساعة للشهر كله.",
    "Target up to today": "الهدف لحد النهارده",
    "{h} hours for the whole month": "{h} ساعة للشهر كله",
    "Add money": "إضافة مبلغ",
    "Deduct money": "خصم مبلغ",
    "Base salary": "الراتب الأساسي",
    "Hours worked": "ساعات العمل",
    "{n} hours short of target": "{n} ساعة أقل من الهدف",
    "On target, nothing added or taken": "على الهدف، لا إضافة ولا خصم",
    "no automatic bonus": "بدون بونص تلقائي",
    "Added by hand": "مضاف يدويًا",
    "Deducted by hand": "مخصوم يدويًا",
    "Net this month": "الصافي هذا الشهر",
    "Nothing added or deducted by hand yet.": "لا إضافات ولا خصومات يدوية بعد.",
    "Salary": "الراتب",
    "how this number was reached": "إزاي الرقم ده اتحسب",
    "Added and deducted by hand": "الإضافات والخصومات اليدوية",
    "Amount": "المبلغ",
    "What is it for": "المبلغ ده عن إيه",
    "Materials, advance, bonus…": "ماتيريال، سلفة، بونص…",
    "Write an amount.": "اكتب مبلغ.",
    "h": "س",
    "Added money to a salary": "أضاف مبلغًا على راتب",
    "Deducted money from a salary": "خصم مبلغًا من راتب",

    /* ---------- patient payments ---------- */
    "Patient payments": "مدفوعات المرضى",
    "No payments recorded for this day yet.": "مفيش مدفوعات متسجلة في اليوم ده.",
    "Paid today": "المدفوع النهارده",
    "Paid on {day}": "المدفوع يوم {day}",
    "Record a payment": "تسجيل دفعة",
    "Delete": "حذف",
    "Delete this payment?": "أحذف الدفعة دي؟",
    "Deleted.": "اتحذفت.",
    "Patient name": "اسم المريض",
    "Note": "ملاحظة",
    "Deposit, remaining balance…": "مقدم، باقي الحساب…",
    "Write the patient name.": "اكتب اسم المريض.",
    "Payment recorded.": "الدفعة اتسجلت.",
    "Patient payments this month": "مدفوعات المرضى هذا الشهر",
    "No payments recorded this month yet.": "مفيش مدفوعات متسجلة الشهر ده.",

    /* ---------- inventory ---------- */
    "Inventory": "الجرد",
    "What is in the clinic, and every change to it.": "اللي في العيادة، وكل حركة عليه.",
    "Add an item": "إضافة صنف",
    "Only you see this screen.": "الشاشة دي لك وحدك.",
    "What is in the clinic.": "اللي في العيادة.",
    "Only the doctor changes the stock. Ask her if something is wrong here.": "الدكتورة بس هي اللي بتغيّر المخزون. كلّمها لو في حاجة غلط.",
    "You and your assistant both see this screen. Every change is kept in the history.": "إنت والمساعدة بتشوفوا الشاشة دي. كل حركة محفوظة في السجل.",
    "Every change you make is kept, with your name on it.": "كل حركة بتعملها محفوظة باسمك.",
    "Nothing in the inventory yet": "الجرد لسه فاضي",
    "Add the materials you keep at the clinic, then add or take out as you use them.": "ضيف الماتيريال اللي بتخزنها في العيادة، وبعدها زوّد أو اسحب حسب الاستخدام.",
    "Take out": "سحب",
    "Add": "إضافة",
    "It starts at the quantity you write, or at zero.": "يبدأ بالكمية اللي تكتبها، أو بصفر.",
    "Material name": "اسم الماتيريال",
    "Composite resin A2": "كومبوزيت A2",
    "Quantity": "الكمية",
    "Unit": "الوحدة",
    "box, tube, piece": "علبة، أنبوبة، قطعة",
    "Add a photo": "إضافة صورة",
    "Write the material name.": "اكتب اسم الماتيريال.",
    "Opening quantity": "الكمية الافتتاحية",
    "Add to the stock": "إضافة للمخزون",
    "Take out of the stock": "سحب من المخزون",
    "now {n}": "حاليًا {n}",
    "How much": "كام",
    "Used on a patient, new delivery…": "اتستخدم لمريض، دفعة جديدة…",
    "Every change, so you can see what the stock was on any day.": "كل حركة، عشان تعرف المخزون كان كام في أي يوم.",
    "No changes recorded yet.": "مفيش حركات متسجلة بعد.",

    /* ---------- outside doctors and material waste ---------- */
    "Material waste": "تهدير الماتيريال",
    "What each outside doctor owes for materials, and what is left for the clinic.": "الماتيريال اللي على كل دكتور من بره، والباقي للعيادة.",
    "No outside doctors yet": "مفيش دكاترة من بره بعد",
    "Add one from Team with the role External doctor, and they sign in with their own login.": "ضيفه من الفريق بدور دكتور خارجي، وبيدخل بحسابه.",
    "The clinic this month": "العيادة هذا الشهر",
    "External doctor": "دكتور خارجي",
    "{n} day(s) this month": "{n} يوم هذا الشهر",
    "Add a day": "إضافة يوم",
    "Materials charged to this doctor": "الماتيريال المحسوبة على الدكتور ده",
    "No materials charged this month.": "مفيش ماتيريال محسوبة الشهر ده.",
    "Charge materials": "تحميل ماتيريال",
    "A day for {name}": "يوم لـ {name}",
    "Arrival, leaving, and what they did that day.": "الحضور والانصراف وعدد الحالات في اليوم.",
    "Arrived": "الحضور",
    "Left": "الانصراف",
    "Number of cases": "عدد الحالات",
    "Cost per case": "سعر الحالة",
    "the total comes off their share": "الإجمالي بيتخصم من نسبته",
    "Composite, alginate, burs": "كومبوزيت، ألجينات، سنون",
    "Price each": "سعر الوحدة",
    "My work": "شغلي",
    "Your cases today": "حالاتك النهارده",
    "You left at {time}": "انصرفت {time}",
    "You are here since {time}": "حاضر من {time}",
    "What you used, and what comes off your share.": "اللي استخدمته، واللي بيتخصم من نسبتك.",
    "Add a material": "إضافة ماتيريال",
    "Cases": "الحالات",
    "Case value": "قيمة الحالات",
    "Share {pct}%": "النسبة {pct}%",
    "Materials": "الماتيريال",
    "Net for the doctor": "صافي الدكتور",
    "Your net": "صافي مستحقاتك",
    "Net for the clinic": "صافي العيادة",
    "External doctor · own cases and materials only": "دكتور خارجي · حالاته وماتيرياله فقط",
    "External doctor (own cases and materials only)": "دكتور خارجي (حالاته وماتيرياله فقط)",
    "Waste": "التهدير",
    "Salary and shares": "الراتب والأنصبة",
    "Base salary in the month": "الراتب الأساسي في الشهر",
    "Target hours in the month": "ساعات الهدف في الشهر",
    "Taken off per hour short": "خصم لكل ساعة ناقصة",
    "Outside doctor share (%)": "نسبة الدكتور الخارجي (%)",
    "These five numbers are the only place the pay rates live. Change one and every month view follows.": "الأرقام الخمسة دي هي المكان الوحيد لمعدلات الدفع. غيّر واحد وكل شاشات الشهر بتتغير."
  };

  window.TB_I18N = {
    AR: AR,
    KEY: KEY,
    lang: function () {
      try { return localStorage.getItem(KEY) === 'ar' ? 'ar' : 'en'; } catch (e) { return 'en'; }
    },
    setLang: function (l) {
      try { localStorage.setItem(KEY, l === 'ar' ? 'ar' : 'en'); } catch (e) {}
    },
    toggle: function () {
      var next = this.lang() === 'ar' ? 'en' : 'ar';
      this.setLang(next);
      return next;
    },
    /* Translate one string. Keys are the English text; {name} placeholders are filled. */
    t: function (text, vars) {
      var out = text;
      if (this.lang() === 'ar' && AR[text]) { out = AR[text]; }
      if (vars) {
        Object.keys(vars).forEach(function (k) {
          out = out.replace(new RegExp('\\{' + k + '\\}', 'g'), vars[k]);
        });
      }
      return out;
    },

    /* Translate the text already on the page, by matching whole strings.
       Runs after every render, so nothing has to be rewritten by hand. */
    applyDom: function (root) {
      root = root || document.body;
      if (!root) { return; }
      var ar = this.lang() === 'ar';
      var ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
      var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
      var nodes = [];
      while (walker.nextNode()) { nodes.push(walker.currentNode); }
      nodes.forEach(function (n) {
        var p = n.parentNode;
        if (!p || /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA)$/.test(p.nodeName)) { return; }
        if (p.closest && p.closest('[data-no-i18n]')) { return; }
        var raw = n.nodeValue || '';
        var key = raw.replace(/\s+/g, ' ').trim();
        if (!key) { return; }
        var own = p.closest ? p.closest('[data-i18n-ar]') : null;
        if (ar) {
          if (!n.__en) { n.__en = raw; }
          if (own) { n.nodeValue = own.getAttribute('data-i18n-ar'); return; }
          if (AR[key]) {
            var lead = /^\s/.test(raw) ? ' ' : '';
            var trail = /\s$/.test(raw) ? ' ' : '';
            n.nodeValue = lead + AR[key] + trail;
          }
        } else if (n.__en) {
          n.nodeValue = n.__en;
        }
      });
      Array.prototype.forEach.call(root.querySelectorAll('*'), function (el) {
        if (el.closest && el.closest('[data-no-i18n]')) { return; }
        ATTRS.forEach(function (a) {
          var v = el.getAttribute(a);
          if (!v) { return; }
          var key = v.replace(/\s+/g, ' ').trim();
          var store = '__en_' + a;
          if (ar) {
            if (!el[store]) { el[store] = v; }
            if (AR[key]) { el.setAttribute(a, AR[key]); }
          } else if (el[store]) {
            el.setAttribute(a, el[store]);
          }
        });
      });
    },

    /* Put the page into the chosen language: direction, language and font. */
    applyShell: function () {
      var ar = this.lang() === 'ar';
      var html = document.documentElement;
      html.setAttribute('lang', ar ? 'ar' : 'en');
      html.setAttribute('dir', ar ? 'rtl' : 'ltr');
      html.classList.toggle('lang-ar', ar);
      Array.prototype.forEach.call(document.querySelectorAll('[data-lang-btn]'), function (b) {
        b.textContent = ar ? 'English' : 'العربية';
        b.setAttribute('aria-label', ar ? 'Switch to English' : 'Switch to Arabic');
      });
    },

    /* One tap: switch language, redraw everything that is on screen. */
    switchTo: function (lang, redraw) {
      this.setLang(lang);
      this.applyShell();
      this.applyDom(document.body);
      if (typeof redraw === 'function') { redraw(); }
    }
  };
})();
