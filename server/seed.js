import bcrypt from 'bcryptjs'

const now = new Date()
const daysAgo = (n) => {
  const d = new Date(now)
  d.setDate(d.getDate() - n)
  return d.toISOString().slice(0, 10)
}
const daysFromNow = (n) => daysAgo(-n)
const iso = (d) => new Date(d).toISOString()
const id = (p) => `${p}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`

export function seedDatabase(db) {
  const run = (sql, params = []) => {
    const stmt = db.prepare(sql)
    return Array.isArray(params) ? stmt.run(...params) : stmt.run(params)
  }
  const hash = (p) => bcrypt.hashSync(p, 10)

  run(
    `INSERT INTO settings(key, value) VALUES
      ('siteName', '"سینا فاکتور"'),
      ('tagline', '"فروش، انبار و حسابداری یکپارچه"'),
      ('supportPhone', '"021-91002200"'),
      ('defaultTaxRate', '9'),
      ('invoicePrefix', '"INV"'),
      ('currency', '"تومان"'),
      ('allowSignup', 'true'),
      ('maintenance', 'false'),
      ('salesTarget', '1200000000')`,
  )

  const businesses = [
    {
      id: 'b1',
      name: 'فروشگاه لوازم خانگی آرین',
      owner: 'مریم کاظمی',
      phone: '021-88776655',
      email: 'info@arian-home.ir',
      address: 'تهران، خیابان ولیعصر، پلاک ۱۲۴',
      economic_code: '411234567890',
      plan: 'pro',
      active: 1,
      color: '#4f46e5',
      invoice_prefix: 'INV',
      tax_rate: 9,
      created_at: daysAgo(240),
    },
    {
      id: 'b2',
      name: 'پخش مواد غذایی پارس',
      owner: 'حسین مرادی',
      phone: '031-32221100',
      email: 'sales@parsfood.ir',
      address: 'اصفهان، خیابان چهارباغ، پلاک ۸',
      economic_code: '411987654321',
      plan: 'enterprise',
      active: 1,
      color: '#0f766e',
      invoice_prefix: 'PS',
      tax_rate: 9,
      created_at: daysAgo(400),
    },
    {
      id: 'b3',
      name: 'دیجیتال سینا',
      owner: 'سینا رضایی',
      phone: '021-91002200',
      email: 'hello@sinadigital.ir',
      address: 'تهران، سعادت‌آباد، برج نگین',
      economic_code: '411555444333',
      plan: 'basic',
      active: 1,
      color: '#b45309',
      invoice_prefix: 'SD',
      tax_rate: 9,
      created_at: daysAgo(95),
    },
    {
      id: 'b4',
      name: 'آتلیه چاپ نقش',
      owner: 'نگار احمدی',
      phone: '051-36001122',
      email: 'info@naghsh.ir',
      address: 'مشهد، بلوار وکیل‌آباد',
      economic_code: '411222333444',
      plan: 'trial',
      active: 0,
      color: '#be123c',
      invoice_prefix: 'NG',
      tax_rate: 9,
      created_at: daysAgo(20),
    },
  ]
  for (const b of businesses) {
    run(
      `INSERT INTO businesses(id,name,owner,phone,email,address,economic_code,plan,active,color,invoice_prefix,tax_rate,created_at)
       VALUES(@id,@name,@owner,@phone,@email,@address,@economic_code,@plan,@active,@color,@invoice_prefix,@tax_rate,@created_at)`,
      b,
    )
  }

  const users = [
    ['u1', 'سینا رضایی', '09121234567', 'admin', 'Admin@1234', 'superadmin', null, 1, 'مالک پلتفرم — دسترسی کامل به همه کسب‌وکارها', daysAgo(410)],
    ['u2', 'مریم کاظمی', '09121111111', 'maryam', '123456', 'admin', 'b1', 1, '', daysAgo(238)],
    ['u3', 'علی صادقی', '09122222222', 'ali', '123456', 'accountant', 'b1', 1, '', daysAgo(200)],
    ['u4', 'رضا نوری', '09123333333', 'reza', '123456', 'seller', 'b1', 1, '', daysAgo(150)],
    ['u5', 'زهرا موسوی', '09124444444', 'zahra', '123456', 'viewer', 'b1', 0, '', daysAgo(120)],
    ['u6', 'حسین مرادی', '09131111111', 'hossein', '123456', 'admin', 'b2', 1, '', daysAgo(390)],
    ['u7', 'سارا کریمی', '09132222222', 'sara', '123456', 'accountant', 'b2', 1, '', daysAgo(320)],
    ['u8', 'امیر جعفری', '09135555555', 'amir', '123456', 'seller', 'b3', 1, '', daysAgo(90)],
    ['u9', 'نگار احمدی', '09151111111', 'negar', '123456', 'admin', 'b4', 1, '', daysAgo(18)],
    ['u10', 'مهدی فراهانی', '09153333333', 'mehdi', '123456', 'viewer', 'b3', 1, '', daysAgo(30)],
  ]
  for (const u of users) {
    run(
      `INSERT INTO users(id,name,mobile,username,password_hash,role,business_id,active,note,created_at,last_login)
       VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
      [...u.slice(0, 4), hash(u[4]), ...u.slice(5), iso(daysAgo(Math.floor(Math.random() * 6)))],
    )
  }

  const accounts = [
    ['acc1', 'b1', 'حساب جاری بانک ملت', 'bank', 'ملت', '6104-3378-1122', 420_000_000, 1, ''],
    ['acc2', 'b1', 'صندوق فروشگاه', 'cash', '', '', 65_000_000, 1, ''],
    ['acc3', 'b1', 'پوز فروشگاه', 'pos', 'پاسارگاد', '9901-2233', 48_500_000, 1, ''],
    ['acc4', 'b2', 'حساب جاری بانک صادرات', 'bank', 'صادرات', '0201-4455', 780_000_000, 1, ''],
    ['acc5', 'b3', 'حساب جاری بانک سامان', 'bank', 'سامان', '8801-9911', 190_000_000, 1, ''],
  ]
  for (const a of accounts) {
    run(
      `INSERT INTO accounts(id,business_id,name,type,bank,number,balance,active,note,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)`,
      [...a, daysAgo(200)],
    )
  }

  const contacts = [
    ['c1', 'b1', 'امیرحسین طاهری', 'person', 'customer', '09123456789', 'customer1@example.ir', 'تهران، سیدخندان', '', ''],
    ['c2', 'b1', 'شرکت ساختمانی آبان', 'company', 'customer', '021-88990011', 'info@aban-co.ir', 'تهران، میرداماد، برج آبان', '411333222111', ''],
    ['c3', 'b1', 'فاطمه رحیمی', 'person', 'customer', '09351112233', '', 'کرج، گوهردشت', '', ''],
    ['c4', 'b1', 'مجتمع تجاری پالادیوم', 'company', 'customer', '021-22334455', 'buy@palladium.ir', 'تهران، زعفرانیه', '411444555666', ''],
    ['c5', 'b1', 'محمد اسدی', 'person', 'customer', '09127778899', '', 'تهران، تهرانپارس', '', ''],
    ['c6', 'b1', 'هتل پارسیان آزادی', 'company', 'customer', '021-66554433', '', 'تهران، بزرگراه چمران', '411777888999', ''],
    ['c7', 'b1', 'سحر بهرامی', 'person', 'customer', '09364445566', '', 'اصفهان، خیابان توحید', '', ''],
    ['c8', 'b1', 'فروشگاه زنجیره‌ای رفاه', 'company', 'customer', '021-55001100', '', 'تهران، شریعتی', '411123123123', ''],
    ['c9', 'b1', 'پارس الکتریک (تأمین‌کننده)', 'company', 'supplier', '021-77889900', 'sales@parselectric.ir', 'تهران، جاده قدیم کرج', '411999888777', 'تأمین‌کننده اصلی'],
    ['c10', 'b1', 'خدمات لجستیک آریا', 'company', 'supplier', '021-44445566', '', 'تهران، شهرک صنعتی', '', ''],
    ['c101', 'b2', 'هایپر مارکت شهر', 'company', 'customer', '031-33445566', 'buy@shahrmarket.ir', 'اصفهان، خیابان امام خمینی', '411321321321', ''],
    ['c102', 'b3', 'کیان مرادی', 'person', 'customer', '09130001122', '', 'تهران، پونک', '', ''],
  ]
  for (const c of contacts) {
    run(
      `INSERT INTO contacts(id,business_id,name,kind,role,phone,email,address,tax_id,note,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
      [...c, daysAgo(180)],
    )
  }

  const categories = [
    ['cat1', 'b1', 'لوازم خانگی', null],
    ['cat2', 'b1', 'یخچال و فریزر', 'cat1'],
    ['cat3', 'b1', 'ماشین لباسشویی و ظرفشویی', 'cat1'],
    ['cat4', 'b1', 'صوتی و تصویری', null],
    ['cat5', 'b1', 'تلویزیون', 'cat4'],
    ['cat6', 'b1', 'لوازم آشپزخانه', null],
    ['cat7', 'b1', 'سرمایش و گرمایش', null],
    ['cat8', 'b1', 'دیجیتال', null],
    ['cat101', 'b2', 'خواربار', null],
    ['cat102', 'b2', 'روغن و برنج', 'cat101'],
    ['cat103', 'b3', 'دیجیتال', null],
    ['cat104', 'b3', 'لپ‌تاپ', 'cat103'],
  ]
  for (const c of categories) {
    run(`INSERT INTO categories(id,business_id,name,parent_id,created_at) VALUES(?,?,?,?,?)`, [...c, daysAgo(300)])
  }

  const products = [
    ['p1', 'b1', 'cat2', 'یخچال ساید بای ساید اسنوا', 'REF-901', '6260101234567', 'دستگاه', 62_500_000, 54_000_000, 8, 3],
    ['p2', 'b1', 'cat3', 'ماشین لباسشویی ۹ کیلویی پاکشوما', 'WSH-902', '6260101234568', 'دستگاه', 28_900_000, 24_500_000, 14, 5],
    ['p3', 'b1', 'cat5', 'تلویزیون هوشمند ۵۵ اینچ جی‌پلاس', 'TV-903', '6260101234569', 'دستگاه', 39_800_000, 33_900_000, 6, 4],
    ['p4', 'b1', 'cat1', 'جاروبرقی پارس‌خزر ۲۲۰۰', 'VAC-904', '6260101234570', 'دستگاه', 8_900_000, 7_150_000, 22, 8],
    ['p5', 'b1', 'cat6', 'مایکروویو سام ۲۵ لیتری', 'MWO-905', '6260101234571', 'دستگاه', 14_200_000, 11_800_000, 3, 5],
    ['p6', 'b1', 'cat6', 'چای‌ساز نوا ۱.۸ لیتری', 'TEA-906', '6260101234572', 'دستگاه', 3_450_000, 2_600_000, 40, 10],
    ['p7', 'b1', 'cat7', 'کولر گازی ۱۸۰۰۰ اینورتر', 'AC-907', '6260101234573', 'دستگاه', 48_000_000, 41_200_000, 5, 2],
    ['p8', 'b1', 'cat7', 'آبگرمکن دیواری بوتان ۴۰ لیتری', 'WH-908', '6260101234574', 'دستگاه', 12_800_000, 10_400_000, 11, 4],
    ['p9', 'b1', 'cat3', 'ماشین ظرفشویی ۱۴ نفره', 'DWS-909', '6260101234575', 'دستگاه', 34_500_000, 29_800_000, 2, 3],
    ['p10', 'b1', 'cat7', 'پنکه برجی ال‌جی', 'FAN-910', '6260101234576', 'دستگاه', 4_950_000, 3_800_000, 18, 6],
    ['p11', 'b1', 'cat8', 'گوشی موبایل سامسونگ A55', 'MOB-911', '6260101234577', 'دستگاه', 21_900_000, 19_400_000, 9, 4],
    ['p12', 'b1', 'cat8', 'هدفون بلوتوثی انکر', 'HDP-912', '6260101234578', 'عدد', 2_450_000, 1_750_000, 35, 12],
    ['p101', 'b2', 'cat102', 'روغن مایع سرخ‌کردنی ۱.۸ لیتری', 'OIL-101', '6260200000011', 'کارتن', 1_450_000, 1_180_000, 240, 60],
    ['p102', 'b2', 'cat102', 'برنج هاشمی ۱۰ کیلویی', 'RIC-102', '6260200000012', 'کیسه', 1_850_000, 1_520_000, 120, 40],
    ['p103', 'b3', 'cat104', 'لپ‌تاپ ایسوس VivoBook 15', 'LAP-103', '6260300000013', 'دستگاه', 42_000_000, 37_500_000, 4, 3],
  ]
  for (const p of products) {
    run(
      `INSERT INTO products(id,business_id,category_id,name,sku,barcode,unit,price,cost,stock,min_stock,active,created_at)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,1,?)`,
      [...p, daysAgo(200)],
    )
  }

  const priceOf = (pid) => products.find((p) => p[0] === pid)[7]
  const nameOf = (pid) => products.find((p) => p[0] === pid)[3]

  const invoiceSeed = [
    ['INV-1001', 'b1', 'sale', 'c1', daysAgo(3), 0, 'paid', [['p1', 1], ['p4', 2]]],
    ['INV-1002', 'b1', 'sale', 'c2', daysAgo(6), 0, 'partial', [['p3', 3], ['p9', 1]]],
    ['INV-1003', 'b1', 'proforma', 'c3', daysAgo(1), 0, 'draft', [['p6', 4]]],
    ['INV-1004', 'b1', 'sale', 'c4', daysAgo(12), 5, 'unpaid', [['p7', 2], ['p10', 3]]],
    ['INV-1005', 'b1', 'sale', 'c5', daysAgo(18), 0, 'paid', [['p2', 1]]],
    ['INV-1006', 'b1', 'sale', 'c6', daysAgo(25), 10, 'paid', [['p1', 2], ['p3', 2], ['p5', 1]]],
    ['INV-1007', 'b1', 'purchase', 'c9', daysAgo(30), 0, 'paid', [['p4', 10]]],
    ['INV-1008', 'b1', 'sale', 'c1', daysAgo(38), 0, 'paid', [['p8', 1], ['p12', 2]]],
    ['INV-1009', 'b1', 'sale', 'c7', daysAgo(45), 0, 'paid', [['p11', 1]]],
    ['INV-1010', 'b1', 'sale', 'c2', daysAgo(52), 5, 'paid', [['p6', 12], ['p12', 3]]],
    ['INV-1011', 'b1', 'sale', 'c4', daysAgo(60), 0, 'partial', [['p9', 2], ['p2', 2]]],
    ['INV-1012', 'b1', 'sale', 'c3', daysAgo(72), 0, 'paid', [['p10', 2]]],
    ['INV-1013', 'b1', 'sale', 'c6', daysAgo(85), 0, 'paid', [['p1', 1], ['p7', 1]]],
    ['INV-1014', 'b1', 'sale', 'c5', daysAgo(96), 0, 'paid', [['p5', 1]]],
    ['INV-1015', 'b1', 'sale', 'c8', daysAgo(108), 8, 'paid', [['p3', 4], ['p11', 3]]],
    ['INV-1016', 'b1', 'sale', 'c1', daysAgo(120), 0, 'paid', [['p6', 6]]],
    ['INV-1017', 'b1', 'sale', 'c2', daysAgo(135), 0, 'paid', [['p8', 2], ['p10', 2]]],
    ['INV-1018', 'b1', 'sale', 'c7', daysAgo(150), 0, 'paid', [['p12', 5]]],
    ['INV-1019', 'b1', 'sale', 'c4', daysAgo(168), 0, 'paid', [['p2', 2], ['p6', 4]]],
    ['INV-1020', 'b1', 'sale', 'c6', daysAgo(8), 0, 'unpaid', [['p11', 2], ['p12', 1]]],
    ['INV-1021', 'b1', 'sale', 'c1', daysAgo(0), 0, 'paid', [['p2', 1], ['p6', 2]]],
    ['INV-1022', 'b1', 'sale', 'c4', daysAgo(1), 0, 'unpaid', [['p7', 3]]],
    ['INV-1023', 'b1', 'sale', 'c3', daysAgo(2), 0, 'paid', [['p5', 2], ['p12', 1]]],
    ['INV-1024', 'b1', 'sale', 'c2', daysAgo(5), 0, 'partial', [['p8', 4], ['p10', 2]]],
    ['PS-501', 'b2', 'sale', 'c101', daysAgo(5), 0, 'paid', [['p101', 120]]],
    ['PS-502', 'b2', 'sale', 'c101', daysAgo(14), 0, 'unpaid', [['p102', 45]]],
    ['PS-503', 'b2', 'sale', 'c101', daysAgo(27), 0, 'paid', [['p101', 80]]],
    ['SD-701', 'b3', 'sale', 'c102', daysAgo(2), 0, 'paid', [['p103', 2]]],
    ['SD-702', 'b3', 'sale', 'c102', daysAgo(19), 0, 'partial', [['p103', 1]]],
  ]

  let idx = 0
  for (const [number, businessId, type, contactId, date, discount, status, items] of invoiceSeed) {
    idx += 1
    const invId = 'i' + idx
    const paySize = idx % 7 === 0 ? 'A5' : 'A4'
    run(
      `INSERT INTO invoices(id,business_id,number,type,contact_id,date,due_date,discount,tax_rate,status,note,print_size,print_orientation,created_by,created_at)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        invId,
        businessId,
        number,
        type,
        contactId,
        date,
        daysFromNow(30 - (idx % 20)),
        discount,
        9,
        status,
        '',
        paySize,
        'portrait',
        businessId === 'b1' ? 'مریم کاظمی' : businessId === 'b2' ? 'حسین مرادی' : 'امیر جعفری',
        iso(date + 'T10:00:00.000Z'),
      ],
    )
    for (const [pid, qty] of items) {
      run(`INSERT INTO invoice_items(id,invoice_id,product_id,name,qty,price,discount) VALUES(?,?,?,?,?,?,0)`, [
        id('itm'),
        invId,
        pid,
        nameOf(pid),
        qty,
        priceOf(pid),
      ])
    }
  }

  const payments = [
    ['receive', 'b1', 'c1', 'acc1', 62_500_000, 3, 'transfer', 'i1'],
    ['receive', 'b1', 'c2', 'acc1', 70_000_000, 6, 'check', 'i2'],
    ['pay', 'b1', 'c9', 'acc1', 320_000_000, 10, 'transfer', 'i7'],
    ['receive', 'b1', 'c4', 'acc3', 180_000_000, 12, 'card', ''],
    ['pay', 'b1', 'c10', 'acc2', 45_000_000, 15, 'cash', ''],
    ['receive', 'b1', 'c6', 'acc1', 96_000_000, 18, 'transfer', 'i5'],
    ['receive', 'b1', 'c8', 'acc2', 30_000_000, 22, 'cash', ''],
    ['pay', 'b1', '', 'acc1', 92_000_000, 30, 'transfer', ''],
    ['receive', 'b1', 'c7', 'acc3', 21_900_000, 45, 'card', 'i9'],
    ['receive', 'b1', 'c1', 'acc2', 15_000_000, 60, 'cash', ''],
    ['receive', 'b2', 'c101', 'acc4', 522_000_000, 5, 'transfer', ''],
    ['receive', 'b3', 'c102', 'acc5', 84_000_000, 2, 'transfer', ''],
  ]
  for (const p of payments) {
    run(
      `INSERT INTO payments(id,business_id,type,contact_id,account_id,amount,date,method,invoice_id,note,created_at)
       VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
      [id('pay'), p[1], p[0], p[2], p[3], p[4], daysAgo(p[5]), p[6], p[7] || null, '', daysAgo(p[5])],
    )
  }

  const checks = [
    ['ch1', 'b1', 'received', 'c2', 'acc1', 'ملت', '845120', 70_000_000, daysFromNow(9), 'pending', 'بابت فاکتور INV-1002'],
    ['ch2', 'b1', 'received', 'c4', 'acc1', 'پاسارگاد', '229871', 180_000_000, daysFromNow(3), 'pending', ''],
    ['ch3', 'b1', 'paid', 'c9', 'acc1', 'صادرات', '551204', 120_000_000, daysAgo(5), 'passed', ''],
    ['ch4', 'b1', 'received', 'c5', 'acc1', 'ملی', '773322', 9_800_000, daysAgo(14), 'bounced', 'نیاز به پیگیری حقوقی'],
    ['ch5', 'b1', 'paid', 'c10', 'acc1', 'تجارت', '110043', 22_500_000, daysFromNow(21), 'pending', ''],
  ]
  for (const c of checks) {
    run(
      `INSERT INTO checks(id,business_id,type,contact_id,account_id,bank,number,amount,due_date,status,note,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
      [...c, daysAgo(20)],
    )
  }

  const installments = [
    ['ins1', 'b1', 'c2', 'فروش ۳ دستگاه تلویزیون', 119_400_000, 6, 4, daysAgo(120), 'active'],
    ['ins2', 'b1', 'c4', 'تجهیز آشپزخانه مجتمع', 250_000_000, 10, 3, daysAgo(90), 'late'],
    ['ins3', 'b1', 'c1', 'خرید یخچال و ماشین لباسشویی', 91_400_000, 4, 4, daysAgo(200), 'done'],
  ]
  for (const i of installments) {
    run(
      `INSERT INTO installments(id,business_id,contact_id,title,total,count,paid_count,start_date,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)`,
      [...i, daysAgo(200)],
    )
  }

  // سامانه مودیان — کارپوشهٔ نمونه و چند صورتحساب الکترونیکی
  run(
    `INSERT INTO tax_config(business_id,memory_id,economic_code,client_id,private_key,mode,endpoint,auto_send,updated_at)
     VALUES(?,?,?,?,?,?,?,?,?)`,
    ['b1', '123456', '411234567890', '', '', 'sandbox', '', 1, iso(daysAgo(2))],
  )

  const taxSeed = [
    ['i1', 'INV-1001', 'c1', 'امیرحسین طاهری', '', 62_500_000 * 2 + 8_900_000 * 2, 'accepted', '1234560320100000010017', 'SIM-0000001001'],
    ['i2', 'INV-1002', 'c2', 'شرکت ساختمانی آبان', '411333222111', 39_800_000 * 3 + 34_500_000, 'accepted', '1234560320600000010023', 'SIM-0000001002'],
    ['i6', 'INV-1006', 'c6', 'هتل پارسیان آزادی', '411777888999', 62_500_000 * 2 + 39_800_000 * 2 + 14_200_000, 'accepted', '1234560321100000010061', 'SIM-0000001006'],
    ['i9', 'INV-1009', 'c7', 'سحر بهرامی', '', 21_900_000, 'rejected', '1234560321500000010094', ''],
    ['i13', 'INV-1013', 'c6', 'هتل پارسیان آزادی', '411777888999', 62_500_000 + 48_000_000, 'canceled', '1234560321800000010132', 'SIM-0000001013'],
    ['i20', 'INV-1020', 'c6', 'هتل پارسیان آزادی', '411777888999', 21_900_000 * 2 + 2_450_000, 'sent', '1234560322100000010206', ''],
  ]
  for (const [invId, number, contactId, buyerName, buyerCode, amount, status, taxId, referenceId] of taxSeed) {
    const taxAmount = Math.round(amount * 0.09)
    run(
      `INSERT INTO tax_invoices(id,business_id,invoice_id,kind,invoice_type,pattern,status,tax_id,reference_id,uid,invoice_number,buyer_name,buyer_economic_code,amount,tax_amount,payload,response,error,sent_at,created_by,created_at,updated_at)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        id('tax'),
        'b1',
        invId,
        'normal',
        'type1',
        '1',
        status,
        taxId,
        referenceId,
        referenceId ? `uid-${referenceId.slice(-6)}` : '',
        number,
        buyerName,
        buyerCode,
        amount + taxAmount,
        taxAmount,
        '',
        JSON.stringify({ simulated: true, status }),
        status === 'rejected' ? 'کد اقتصادی خریدار با اطلاعات ثبت‌شده در سامانه مطابقت ندارد.' : '',
        status === 'sent' ? null : iso(daysAgo(1)),
        'مریم کاظمی',
        iso(daysAgo(4)),
        iso(daysAgo(1)),
      ],
    )
  }

  db.prepare(`INSERT INTO logs(id,user_id,user_name,action,at) VALUES(?,?,?,?,?)`).run(
    id('log'),
    'u1',
    'سینا رضایی',
    'داده‌های اولیه سامانه ایجاد شد',
    new Date().toISOString(),
  )
}
