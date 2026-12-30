from decimal import Decimal
from django.core.management.base import BaseCommand
from core.models import Category, Coupon, HomeBanner, PlatformSetting, Product, SellerWallet, ServiceableZone, User

CATALOG_DATA = [
  {
    "cat": "mobiles",
    "brand": "Apple",
    "title": "Apple iPhone 15 (128 GB) Purple",
    "mrp": 79999,
    "selling_price": 69999,
    "sizes": [
      "128GB",
      "256GB"
    ],
    "colors": [
      "#A855F7",
      "#111827"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=600",
    "is_flash_deal": False,
    "is_best_offer": False
  },
  {
    "cat": "mobiles",
    "brand": "Samsung",
    "title": "Samsung Galaxy S24 5G (256 GB)",
    "mrp": 89999,
    "selling_price": 74999,
    "sizes": [
      "128GB",
      "256GB"
    ],
    "colors": [
      "#111827",
      "#E5E7EB"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1610945265064-0e34e5519bbf?w=600",
    "is_flash_deal": False,
    "is_best_offer": False
  },
  {
    "cat": "mobiles",
    "brand": "OnePlus",
    "title": "OnePlus Nord CE 4 5G (8GB/128GB)",
    "mrp": 27999,
    "selling_price": 24999,
    "sizes": [
      "128GB",
      "256GB"
    ],
    "colors": [
      "#0F766E",
      "#111827"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1598327105666-5b89351aff97?w=600",
    "is_flash_deal": False,
    "is_best_offer": True
  },
  {
    "cat": "mobiles",
    "brand": "Realme",
    "title": "Realme GT Neo 6 5G (12GB/256GB)",
    "mrp": 34999,
    "selling_price": 28999,
    "sizes": [
      "256GB"
    ],
    "colors": [
      "#2563EB",
      "#111827"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=600",
    "is_flash_deal": False,
    "is_best_offer": False
  },
  {
    "cat": "mobiles",
    "brand": "Redmi",
    "title": "Redmi Note 14 Pro 5G (8GB/256GB)",
    "mrp": 29999,
    "selling_price": 23999,
    "sizes": [
      "128GB",
      "256GB"
    ],
    "colors": [
      "#7C3AED",
      "#111827"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1610945265064-0e34e5519bbf?w=600",
    "is_flash_deal": True,
    "is_best_offer": False
  },
  {
    "cat": "mobiles",
    "brand": "Vivo",
    "title": "Vivo V30 5G Portrait Edition (128GB)",
    "mrp": 36999,
    "selling_price": 31999,
    "sizes": [
      "128GB",
      "256GB"
    ],
    "colors": [
      "#0EA5E9",
      "#111827"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1598327105666-5b89351aff97?w=600",
    "is_flash_deal": False,
    "is_best_offer": True
  },
  {
    "cat": "mobiles",
    "brand": "Poco",
    "title": "POCO X6 Pro 5G Gaming Edition",
    "mrp": 30999,
    "selling_price": 25499,
    "sizes": [
      "256GB"
    ],
    "colors": [
      "#F59E0B",
      "#111827"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=600",
    "is_flash_deal": False,
    "is_best_offer": False
  },
  {
    "cat": "mobiles",
    "brand": "Motorola",
    "title": "Motorola Edge 50 Fusion 5G",
    "mrp": 25999,
    "selling_price": 21999,
    "sizes": [
      "128GB",
      "256GB"
    ],
    "colors": [
      "#1D4ED8",
      "#111827"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=600",
    "is_flash_deal": False,
    "is_best_offer": False
  },
  {
    "cat": "women",
    "brand": "ShopX Ethnic",
    "title": "Women's Embroidered Anarkali Dress",
    "mrp": 1999,
    "selling_price": 1000,
    "sizes": [
      "S",
      "M",
      "L",
      "XL",
      "XXL"
    ],
    "colors": [
      "#7F1D1D",
      "#1D4ED8",
      "#15803D",
      "#EC4899"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": True,
    "thumbnail_url": "https://images.unsplash.com/photo-1595777457583-95e059d581b8?w=600",
    "is_flash_deal": False,
    "is_best_offer": True
  },
  {
    "cat": "women",
    "brand": "Biba",
    "title": "Floral Printed Georgette Straight Kurti",
    "mrp": 1499,
    "selling_price": 699,
    "sizes": [
      "S",
      "M",
      "L",
      "XL"
    ],
    "colors": [
      "#EC4899",
      "#2563EB",
      "#111827"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": True,
    "thumbnail_url": "https://images.unsplash.com/photo-1595777457583-95e059d581b8?w=600",
    "is_flash_deal": True,
    "is_best_offer": False
  },
  {
    "cat": "women",
    "brand": "Vark",
    "title": "Royal Banarasi Silk Festive Saree",
    "mrp": 4499,
    "selling_price": 2199,
    "sizes": [
      "Free Size"
    ],
    "colors": [
      "#7F1D1D",
      "#1D4ED8",
      "#D97706"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": True,
    "thumbnail_url": "https://images.unsplash.com/photo-1595777457583-95e059d581b8?w=600",
    "is_flash_deal": False,
    "is_best_offer": False
  },
  {
    "cat": "women",
    "brand": "Aurelia",
    "title": "Lucknowi Chikankari Cotton Kurti",
    "mrp": 1799,
    "selling_price": 899,
    "sizes": [
      "S",
      "M",
      "L",
      "XL",
      "XXL"
    ],
    "colors": [
      "#FFFFFF",
      "#EC4899",
      "#38BDF8"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": True,
    "thumbnail_url": "https://images.unsplash.com/photo-1618932260643-eee4a2f652a6?w=600",
    "is_flash_deal": False,
    "is_best_offer": True
  },
  {
    "cat": "women",
    "brand": "Zara Style",
    "title": "Women's High-Waist Slim Denim Jeans",
    "mrp": 2299,
    "selling_price": 1199,
    "sizes": [
      "28",
      "30",
      "32",
      "34"
    ],
    "colors": [
      "#1E3A8A",
      "#111827"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": True,
    "thumbnail_url": "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=600",
    "is_flash_deal": False,
    "is_best_offer": False
  },
  {
    "cat": "women",
    "brand": "Indya",
    "title": "Pleated Party Wear Maxi Gown",
    "mrp": 3499,
    "selling_price": 1699,
    "sizes": [
      "S",
      "M",
      "L",
      "XL"
    ],
    "colors": [
      "#1D4ED8",
      "#7F1D1D",
      "#111827"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": True,
    "thumbnail_url": "https://images.unsplash.com/photo-1595777457583-95e059d581b8?w=600",
    "is_flash_deal": False,
    "is_best_offer": False
  },
  {
    "cat": "women",
    "brand": "Libas",
    "title": "Rayon Printed Kurta & Palazzo Set",
    "mrp": 2499,
    "selling_price": 1149,
    "sizes": [
      "S",
      "M",
      "L",
      "XL",
      "XXL"
    ],
    "colors": [
      "#15803D",
      "#EC4899",
      "#1D4ED8"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": True,
    "thumbnail_url": "https://images.unsplash.com/photo-1618932260643-eee4a2f652a6?w=600",
    "is_flash_deal": True,
    "is_best_offer": True
  },
  {
    "cat": "women",
    "brand": "Vero Moda",
    "title": "Floral Puff Sleeve Casual Top",
    "mrp": 1299,
    "selling_price": 499,
    "sizes": [
      "XS",
      "S",
      "M",
      "L",
      "XL"
    ],
    "colors": [
      "#EC4899",
      "#FFFFFF",
      "#111827"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": True,
    "thumbnail_url": "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=600",
    "is_flash_deal": False,
    "is_best_offer": False
  },
  {
    "cat": "women",
    "brand": "ShopX Bridal",
    "title": "Mirror Work Festive Lehenga Choli",
    "mrp": 5999,
    "selling_price": 2899,
    "sizes": [
      "S",
      "M",
      "L",
      "XL"
    ],
    "colors": [
      "#7F1D1D",
      "#15803D",
      "#D97706"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": True,
    "thumbnail_url": "https://images.unsplash.com/photo-1595777457583-95e059d581b8?w=600",
    "is_flash_deal": False,
    "is_best_offer": False
  },
  {
    "cat": "women",
    "brand": "H&M Style",
    "title": "Soft Knit Winter Wool Cardigan",
    "mrp": 1999,
    "selling_price": 999,
    "sizes": [
      "S",
      "M",
      "L",
      "XL"
    ],
    "colors": [
      "#92400E",
      "#111827",
      "#E5E7EB"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": True,
    "thumbnail_url": "https://images.unsplash.com/photo-1595777457583-95e059d581b8?w=600",
    "is_flash_deal": False,
    "is_best_offer": True
  },
  {
    "cat": "men",
    "brand": "Peter England",
    "title": "Men's Slim Fit Cotton Oxford Shirt",
    "mrp": 1799,
    "selling_price": 849,
    "sizes": [
      "S",
      "M",
      "L",
      "XL",
      "XXL"
    ],
    "colors": [
      "#FFFFFF",
      "#2563EB",
      "#111827"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": True,
    "thumbnail_url": "https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?w=600",
    "is_flash_deal": False,
    "is_best_offer": False
  },
  {
    "cat": "men",
    "brand": "Roadster",
    "title": "Oversized Cotton Streetwear T-Shirt",
    "mrp": 999,
    "selling_price": 449,
    "sizes": [
      "S",
      "M",
      "L",
      "XL"
    ],
    "colors": [
      "#111827",
      "#FFFFFF",
      "#1D4ED8"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": True,
    "thumbnail_url": "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=600",
    "is_flash_deal": True,
    "is_best_offer": False
  },
  {
    "cat": "men",
    "brand": "Levi's",
    "title": "Men's Classic Tapered Blue Jeans",
    "mrp": 2999,
    "selling_price": 1599,
    "sizes": [
      "30",
      "32",
      "34",
      "36"
    ],
    "colors": [
      "#1E3A8A",
      "#111827"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": True,
    "thumbnail_url": "https://images.unsplash.com/photo-1542272604-787c3835535d?w=600",
    "is_flash_deal": False,
    "is_best_offer": True
  },
  {
    "cat": "men",
    "brand": "Allen Solly",
    "title": "Formal Stretch Cotton Chinos",
    "mrp": 2199,
    "selling_price": 1199,
    "sizes": [
      "30",
      "32",
      "34",
      "36"
    ],
    "colors": [
      "#111827",
      "#78716C",
      "#1E3A8A"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": True,
    "thumbnail_url": "https://images.unsplash.com/photo-1542272604-787c3835535d?w=600",
    "is_flash_deal": False,
    "is_best_offer": False
  },
  {
    "cat": "men",
    "brand": "Manyavar Style",
    "title": "Men's Festive Silk Blend Kurta Pajama",
    "mrp": 2999,
    "selling_price": 1499,
    "sizes": [
      "S",
      "M",
      "L",
      "XL",
      "XXL"
    ],
    "colors": [
      "#1D4ED8",
      "#D97706",
      "#7F1D1D"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": True,
    "thumbnail_url": "https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?w=600",
    "is_flash_deal": False,
    "is_best_offer": False
  },
  {
    "cat": "men",
    "brand": "HRX",
    "title": "Winter Fleece Hooded Sweatshirt",
    "mrp": 1999,
    "selling_price": 999,
    "sizes": [
      "M",
      "L",
      "XL",
      "XXL"
    ],
    "colors": [
      "#111827",
      "#374151",
      "#1D4ED8"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": True,
    "thumbnail_url": "https://images.unsplash.com/photo-1551028719-00167b16eac5?w=600",
    "is_flash_deal": False,
    "is_best_offer": True
  },
  {
    "cat": "men",
    "brand": "Highlander",
    "title": "Men's Lightweight Bomber Jacket",
    "mrp": 2799,
    "selling_price": 1349,
    "sizes": [
      "M",
      "L",
      "XL",
      "XXL"
    ],
    "colors": [
      "#111827",
      "#14532D"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": True,
    "thumbnail_url": "https://images.unsplash.com/photo-1551028719-00167b16eac5?w=600",
    "is_flash_deal": True,
    "is_best_offer": False
  },
  {
    "cat": "men",
    "brand": "US Polo",
    "title": "Classic Pique Polo Collar T-Shirt",
    "mrp": 1499,
    "selling_price": 749,
    "sizes": [
      "S",
      "M",
      "L",
      "XL"
    ],
    "colors": [
      "#1D4ED8",
      "#FFFFFF",
      "#EF4444"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": True,
    "thumbnail_url": "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=600",
    "is_flash_deal": False,
    "is_best_offer": False
  },
  {
    "cat": "shoes",
    "brand": "Nike",
    "title": "Nike Air Max 270 Running Shoes",
    "mrp": 9999,
    "selling_price": 4999,
    "sizes": [
      "UK 6",
      "UK 7",
      "UK 8",
      "UK 9",
      "UK 10"
    ],
    "colors": [
      "#111827",
      "#FFFFFF",
      "#2563EB",
      "#EF4444"
    ],
    "supports_foot_scanner": True,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=600",
    "is_flash_deal": False,
    "is_best_offer": True
  },
  {
    "cat": "shoes",
    "brand": "Adidas",
    "title": "Adidas Ultraboost Light Sports Shoes",
    "mrp": 8999,
    "selling_price": 4599,
    "sizes": [
      "UK 6",
      "UK 7",
      "UK 8",
      "UK 9",
      "UK 10"
    ],
    "colors": [
      "#111827",
      "#FFFFFF"
    ],
    "supports_foot_scanner": True,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1606107557195-0e29a4b5b4aa?w=600",
    "is_flash_deal": False,
    "is_best_offer": False
  },
  {
    "cat": "shoes",
    "brand": "Puma",
    "title": "Puma Smash V2 Casual Sneakers",
    "mrp": 4999,
    "selling_price": 2299,
    "sizes": [
      "UK 6",
      "UK 7",
      "UK 8",
      "UK 9",
      "UK 10"
    ],
    "colors": [
      "#FFFFFF",
      "#111827",
      "#2563EB"
    ],
    "supports_foot_scanner": True,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1549298916-b41d501d3772?w=600",
    "is_flash_deal": False,
    "is_best_offer": False
  },
  {
    "cat": "shoes",
    "brand": "Campus",
    "title": "Campus North Plus Running Shoes",
    "mrp": 1899,
    "selling_price": 999,
    "sizes": [
      "UK 6",
      "UK 7",
      "UK 8",
      "UK 9",
      "UK 10"
    ],
    "colors": [
      "#1D4ED8",
      "#111827"
    ],
    "supports_foot_scanner": True,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=600",
    "is_flash_deal": True,
    "is_best_offer": True
  },
  {
    "cat": "shoes",
    "brand": "Woodland",
    "title": "Woodland Genuine Leather Outdoor Boots",
    "mrp": 4995,
    "selling_price": 2999,
    "sizes": [
      "UK 7",
      "UK 8",
      "UK 9",
      "UK 10"
    ],
    "colors": [
      "#78350F",
      "#111827"
    ],
    "supports_foot_scanner": True,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1608231387042-66d1773070a5?w=600",
    "is_flash_deal": False,
    "is_best_offer": False
  },
  {
    "cat": "shoes",
    "brand": "Bata",
    "title": "Bata Formal Black Derby Leather Shoes",
    "mrp": 2499,
    "selling_price": 1399,
    "sizes": [
      "UK 6",
      "UK 7",
      "UK 8",
      "UK 9",
      "UK 10"
    ],
    "colors": [
      "#111827",
      "#78350F"
    ],
    "supports_foot_scanner": True,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1608231387042-66d1773070a5?w=600",
    "is_flash_deal": False,
    "is_best_offer": False
  },
  {
    "cat": "shoes",
    "brand": "Red Tape",
    "title": "Red Tape Memory Foam Walking Shoes",
    "mrp": 4599,
    "selling_price": 1499,
    "sizes": [
      "UK 6",
      "UK 7",
      "UK 8",
      "UK 9",
      "UK 10"
    ],
    "colors": [
      "#E5E7EB",
      "#111827",
      "#2563EB"
    ],
    "supports_foot_scanner": True,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1606107557195-0e29a4b5b4aa?w=600",
    "is_flash_deal": False,
    "is_best_offer": True
  },
  {
    "cat": "shoes",
    "brand": "Crocs",
    "title": "Crocs Classic Comfort Waterproof Clogs",
    "mrp": 3995,
    "selling_price": 2199,
    "sizes": [
      "UK 6",
      "UK 7",
      "UK 8",
      "UK 9"
    ],
    "colors": [
      "#111827",
      "#2563EB",
      "#E5E7EB"
    ],
    "supports_foot_scanner": True,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1549298916-b41d501d3772?w=600",
    "is_flash_deal": False,
    "is_best_offer": False
  },
  {
    "cat": "shoes",
    "brand": "Metro",
    "title": "Women's Cushioned Block Heel Sandals",
    "mrp": 1999,
    "selling_price": 899,
    "sizes": [
      "UK 4",
      "UK 5",
      "UK 6",
      "UK 7"
    ],
    "colors": [
      "#D97706",
      "#111827",
      "#EC4899"
    ],
    "supports_foot_scanner": True,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1549298916-b41d501d3772?w=600",
    "is_flash_deal": True,
    "is_best_offer": False
  },
  {
    "cat": "electronics",
    "brand": "Sony",
    "title": "Sony WH-1000XM5 Noise Cancelling Headphones",
    "mrp": 34999,
    "selling_price": 29999,
    "sizes": [
      "Standard"
    ],
    "colors": [
      "#111827",
      "#E5E7EB"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600",
    "is_flash_deal": False,
    "is_best_offer": True
  },
  {
    "cat": "electronics",
    "brand": "Apple",
    "title": "Apple Watch Series 9 GPS (45mm)",
    "mrp": 44900,
    "selling_price": 41999,
    "sizes": [
      "41mm",
      "45mm"
    ],
    "colors": [
      "#111827",
      "#EF4444"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1546868871-7041f2a55e12?w=600",
    "is_flash_deal": False,
    "is_best_offer": False
  },
  {
    "cat": "electronics",
    "brand": "boAt",
    "title": "boAt Airdopes 141 Pro TWS Earbuds",
    "mrp": 2999,
    "selling_price": 1199,
    "sizes": [
      "Standard"
    ],
    "colors": [
      "#111827",
      "#2563EB"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=600",
    "is_flash_deal": False,
    "is_best_offer": False
  },
  {
    "cat": "electronics",
    "brand": "JBL",
    "title": "JBL Flip 6 Waterproof Bluetooth Speaker",
    "mrp": 13999,
    "selling_price": 9999,
    "sizes": [
      "Standard"
    ],
    "colors": [
      "#111827",
      "#EF4444",
      "#2563EB"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600",
    "is_flash_deal": False,
    "is_best_offer": True
  },
  {
    "cat": "electronics",
    "brand": "HP",
    "title": "HP Pavilion 15 Laptop (16GB/512GB SSD)",
    "mrp": 68999,
    "selling_price": 59999,
    "sizes": [
      "15.6 inch"
    ],
    "colors": [
      "#9CA3AF"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=600",
    "is_flash_deal": True,
    "is_best_offer": False
  },
  {
    "cat": "electronics",
    "brand": "Samsung",
    "title": "Samsung 25W Super Fast Type-C Charger",
    "mrp": 1699,
    "selling_price": 999,
    "sizes": [
      "Standard"
    ],
    "colors": [
      "#FFFFFF",
      "#111827"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=600",
    "is_flash_deal": False,
    "is_best_offer": False
  },
  {
    "cat": "electronics",
    "brand": "Logitech",
    "title": "Logitech M331 Silent Wireless Mouse",
    "mrp": 1495,
    "selling_price": 899,
    "sizes": [
      "Standard"
    ],
    "colors": [
      "#111827",
      "#2563EB"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=600",
    "is_flash_deal": False,
    "is_best_offer": True
  },
  {
    "cat": "electronics",
    "brand": "Xiaomi",
    "title": "Mi 20000mAh 33W Fast Charging Power Bank",
    "mrp": 2999,
    "selling_price": 1799,
    "sizes": [
      "20000mAh"
    ],
    "colors": [
      "#111827",
      "#FFFFFF"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1546868871-7041f2a55e12?w=600",
    "is_flash_deal": False,
    "is_best_offer": False
  },
  {
    "cat": "home",
    "brand": "Prestige",
    "title": "Prestige PIC 20 1600W Induction Cooktop",
    "mrp": 3295,
    "selling_price": 1899,
    "sizes": [
      "Standard"
    ],
    "colors": [
      "#111827"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1556911220-bff31c812dba?w=600",
    "is_flash_deal": False,
    "is_best_offer": False
  },
  {
    "cat": "home",
    "brand": "Milton",
    "title": "Milton Thermosteel Hot & Cold Flask 1L",
    "mrp": 1299,
    "selling_price": 899,
    "sizes": [
      "1 Litre"
    ],
    "colors": [
      "#9CA3AF",
      "#111827"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?w=600",
    "is_flash_deal": True,
    "is_best_offer": True
  },
  {
    "cat": "home",
    "brand": "Philips",
    "title": "Philips Digital Air Fryer 4.1L (Rapid Air)",
    "mrp": 9995,
    "selling_price": 6999,
    "sizes": [
      "4.1L"
    ],
    "colors": [
      "#111827"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1556911220-bff31c812dba?w=600",
    "is_flash_deal": False,
    "is_best_offer": False
  },
  {
    "cat": "home",
    "brand": "Bombay Dyeing",
    "title": "Pure Cotton King Size Bedsheet + 2 Pillows",
    "mrp": 1999,
    "selling_price": 849,
    "sizes": [
      "King"
    ],
    "colors": [
      "#2563EB",
      "#EC4899"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?w=600",
    "is_flash_deal": False,
    "is_best_offer": False
  },
  {
    "cat": "home",
    "brand": "Bajaj",
    "title": "Bajaj Rex 750W Mixer Grinder (3 Jars)",
    "mrp": 4299,
    "selling_price": 2599,
    "sizes": [
      "750W"
    ],
    "colors": [
      "#FFFFFF"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1556911220-bff31c812dba?w=600",
    "is_flash_deal": False,
    "is_best_offer": True
  },
  {
    "cat": "home",
    "brand": "Wipro",
    "title": "Wipro Rechargeable LED Study Desk Lamp",
    "mrp": 1499,
    "selling_price": 749,
    "sizes": [
      "Standard"
    ],
    "colors": [
      "#FFFFFF",
      "#111827"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?w=600",
    "is_flash_deal": False,
    "is_best_offer": False
  },
  {
    "cat": "beauty",
    "brand": "Minimalist",
    "title": "Minimalist 10% Vitamin C Face Serum 30ml",
    "mrp": 699,
    "selling_price": 599,
    "sizes": [
      "30ml"
    ],
    "colors": [
      "#FFFFFF"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1556228720-195a672e8a03?w=600",
    "is_flash_deal": True,
    "is_best_offer": False
  },
  {
    "cat": "beauty",
    "brand": "Cetaphil",
    "title": "Cetaphil Gentle Skin Cleanser 250ml",
    "mrp": 749,
    "selling_price": 649,
    "sizes": [
      "250ml"
    ],
    "colors": [
      "#FFFFFF"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1556228720-195a672e8a03?w=600",
    "is_flash_deal": False,
    "is_best_offer": True
  },
  {
    "cat": "beauty",
    "brand": "Philips",
    "title": "Philips BT3231 Rechargeable Beard Trimmer",
    "mrp": 2195,
    "selling_price": 1399,
    "sizes": [
      "Standard"
    ],
    "colors": [
      "#111827",
      "#2563EB"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1596462502278-27bfdc403348?w=600",
    "is_flash_deal": False,
    "is_best_offer": False
  },
  {
    "cat": "beauty",
    "brand": "Mamaearth",
    "title": "Mamaearth Onion Hair Oil for Hair Fall 250ml",
    "mrp": 599,
    "selling_price": 449,
    "sizes": [
      "250ml"
    ],
    "colors": [
      "#92400E"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1556228720-195a672e8a03?w=600",
    "is_flash_deal": False,
    "is_best_offer": False
  },
  {
    "cat": "beauty",
    "brand": "Lakme",
    "title": "Lakme 9to5 Primer + Matte Lipstick Combo",
    "mrp": 1100,
    "selling_price": 699,
    "sizes": [
      "Pack of 2"
    ],
    "colors": [
      "#7F1D1D",
      "#EC4899"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1596462502278-27bfdc403348?w=600",
    "is_flash_deal": False,
    "is_best_offer": True
  },
  {
    "cat": "beauty",
    "brand": "Nivea",
    "title": "Nivea Soft Light Moisturizing Cream 300ml",
    "mrp": 525,
    "selling_price": 349,
    "sizes": [
      "300ml"
    ],
    "colors": [
      "#FFFFFF"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1556228720-195a672e8a03?w=600",
    "is_flash_deal": True,
    "is_best_offer": False
  }
]


FOOD_CATALOG_DATA = [
  {
    "cat": "food",
    "brand": "Saheb Bijulpur Kitchen",
    "title": "Special Bihari Bhuja (Chura Matar Mix)",
    "mrp": 50,
    "selling_price": 40,
    "sizes": [
      "Regular Pack",
      "Family Pack"
    ],
    "colors": [
      "#D97706"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1601050690597-df0568f70950?w=600",
    "is_flash_deal": True,
    "is_best_offer": True,
    "is_saheb_food": True
  },
  {
    "cat": "food",
    "brand": "Saheb Bijulpur Kitchen",
    "title": "Garam Aalu Chap (4 Pcs + Hari Chutney)",
    "mrp": 50,
    "selling_price": 40,
    "sizes": [
      "4 Pcs",
      "8 Pcs"
    ],
    "colors": [
      "#B45309"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1601050690117-94f5f6fa8bd7?w=600",
    "is_flash_deal": True,
    "is_best_offer": True,
    "is_saheb_food": True
  },
  {
    "cat": "food",
    "brand": "Saheb Bijulpur Kitchen",
    "title": "Crispy Samosa Plate (2 Pcs + Chhola)",
    "mrp": 40,
    "selling_price": 30,
    "sizes": [
      "2 Pcs",
      "4 Pcs"
    ],
    "colors": [
      "#D97706"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1601050690597-df0568f70950?w=600",
    "is_flash_deal": True,
    "is_best_offer": True,
    "is_saheb_food": True
  },
  {
    "cat": "food",
    "brand": "Saheb Bijulpur Kitchen",
    "title": "Street Style Veg Chowmein (Full Plate)",
    "mrp": 80,
    "selling_price": 60,
    "sizes": [
      "Half",
      "Full"
    ],
    "colors": [
      "#EF4444"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1585032226651-759b368d7246?w=600",
    "is_flash_deal": True,
    "is_best_offer": True,
    "is_saheb_food": True
  },
  {
    "cat": "food",
    "brand": "Saheb Bijulpur Kitchen",
    "title": "Special Paneer Chowmein (Full Plate)",
    "mrp": 110,
    "selling_price": 90,
    "sizes": [
      "Half",
      "Full"
    ],
    "colors": [
      "#EF4444"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1618932260643-eee4a2f652a6?w=600",
    "is_flash_deal": True,
    "is_best_offer": True,
    "is_saheb_food": True
  },
  {
    "cat": "food",
    "brand": "Saheb Bijulpur Kitchen",
    "title": "Double Egg Spicy Kolkata Roll",
    "mrp": 75,
    "selling_price": 60,
    "sizes": [
      "Single Egg",
      "Double Egg"
    ],
    "colors": [
      "#F59E0B"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=600",
    "is_flash_deal": True,
    "is_best_offer": True,
    "is_saheb_food": True
  },
  {
    "cat": "food",
    "brand": "Saheb Bijulpur Kitchen",
    "title": "Special Masala Paneer Kathi Roll",
    "mrp": 90,
    "selling_price": 70,
    "sizes": [
      "Regular",
      "Jumbo"
    ],
    "colors": [
      "#F59E0B"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1565299585323-38d6b0865b47?w=600",
    "is_flash_deal": True,
    "is_best_offer": True,
    "is_saheb_food": True
  },
  {
    "cat": "food",
    "brand": "Saheb Bijulpur Kitchen",
    "title": "Desi Spicy Chicken Roll",
    "mrp": 110,
    "selling_price": 90,
    "sizes": [
      "Regular",
      "Double Chicken"
    ],
    "colors": [
      "#DC2626"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=600",
    "is_flash_deal": True,
    "is_best_offer": True,
    "is_saheb_food": True
  },
  {
    "cat": "food",
    "brand": "Saheb Bijulpur Kitchen",
    "title": "Hot Steamed Veg Momos (8 Pcs + Red Chutney)",
    "mrp": 80,
    "selling_price": 60,
    "sizes": [
      "8 Pcs",
      "12 Pcs"
    ],
    "colors": [
      "#EF4444"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1534422298391-e4f8c172dddb?w=600",
    "is_flash_deal": True,
    "is_best_offer": True,
    "is_saheb_food": True
  },
  {
    "cat": "food",
    "brand": "Saheb Bijulpur Kitchen",
    "title": "Crispy Paneer Chilli Dry (Half Plate)",
    "mrp": 140,
    "selling_price": 110,
    "sizes": [
      "Half",
      "Full"
    ],
    "colors": [
      "#DC2626"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=600",
    "is_flash_deal": True,
    "is_best_offer": True,
    "is_saheb_food": True
  },
  {
    "cat": "food",
    "brand": "Saheb Bijulpur Kitchen",
    "title": "Desi Ghee Litti Chokha (2 Pcs + Chutney)",
    "mrp": 65,
    "selling_price": 50,
    "sizes": [
      "2 Pcs",
      "4 Pcs"
    ],
    "colors": [
      "#92400E"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=600",
    "is_flash_deal": True,
    "is_best_offer": True,
    "is_saheb_food": True
  },
  {
    "cat": "food",
    "brand": "Saheb Bijulpur Kitchen",
    "title": "Bijulpur Evening Combo (Bhuja + Aalu Chap + Roll)",
    "mrp": 130,
    "selling_price": 99,
    "sizes": [
      "Combo Pack"
    ],
    "colors": [
      "#1565FF"
    ],
    "supports_foot_scanner": False,
    "supports_cloth_tryon": False,
    "thumbnail_url": "https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=600",
    "is_flash_deal": True,
    "is_best_offer": True,
    "is_saheb_food": True
  }
]


class Command(BaseCommand):
    help = "Seeds ShopX v2: Motihari district pincodes, 4 role accounts, banners, 7 categories, and 55 professional products"

    def handle(self, *args, **options):
        accounts = [
            ("admin@shopx.in", "admin123", "ADMIN", "Saheb Admin", "", True),
            ("seller@shopx.in", "seller123", "SELLER", "Pixora Store", "Pixora Fashion & Tech", False),
            ("sahebkumarsahni0@gmail.com", "saheb123", "SELLER", "Saheb Sahni (Food Seller)", "Saheb Bijulpur Food Hub", False),
            ("delivery@shopx.in", "delivery123", "DELIVERY", "Raju Delivery Partner", "", False),
            ("6302802976", "user123", "CUSTOMER", "Saheb Kumar", "", False),
        ]
        users = {}
        for uname, pwd, role, fname, shop, is_super in accounts:
            u, _ = User.objects.get_or_create(
                username=uname,
                defaults={
                    "email": uname if "@" in uname else "customer@shopx.in",
                    "phone": uname if uname.isdigit() else "6302802976",
                    "first_name": fname,
                    "role": role,
                    "shop_name": shop,
                    "shop_address": "Motihari, East Champaran, Bihar 845401" if shop else "",
                    "is_verified_seller": role == "SELLER",
                    "assigned_block": "Motihari Town & Turkauliya" if role == "DELIVERY" else "",
                    "is_staff": is_super,
                    "is_superuser": is_super,
                },
            )
            u.set_password(pwd)
            u.save()
            users[uname] = u
            if role not in users:
                users[role] = u

        SellerWallet.objects.get_or_create(seller=users["SELLER"])
        SellerWallet.objects.get_or_create(seller=users["sahebkumarsahni0@gmail.com"])

        motihari_zones = [
            ("845401", "Motihari Town", True, Decimal("35.00"), Decimal("499.00"), Decimal("35.00"), Decimal("0.00")),
            ("845435", "Bankti / Chainpur", False, Decimal("35.00"), Decimal("499.00"), Decimal("35.00"), Decimal("5.00")),
            ("845437", "Turkauliya", False, Decimal("35.00"), Decimal("499.00"), Decimal("35.00"), Decimal("5.00")),
            ("845412", "Chakia", False, Decimal("40.00"), Decimal("599.00"), Decimal("35.00"), Decimal("10.00")),
            ("845305", "Raxaul", False, Decimal("45.00"), Decimal("699.00"), Decimal("35.00"), Decimal("15.00")),
            ("845418", "Dhaka", False, Decimal("45.00"), Decimal("599.00"), Decimal("35.00"), Decimal("10.00")),
            ("845411", "Areraj", False, Decimal("40.00"), Decimal("599.00"), Decimal("35.00"), Decimal("10.00")),
            ("845424", "Kesaria", False, Decimal("45.00"), Decimal("599.00"), Decimal("35.00"), Decimal("10.00")),
            ("845456", "Sugauli", False, Decimal("40.00"), Decimal("599.00"), Decimal("35.00"), Decimal("10.00")),
            ("845426", "Mehsi", False, Decimal("45.00"), Decimal("599.00"), Decimal("35.00"), Decimal("10.00")),
        ]
        for pin, blk, is_town, cust_fee, free_min, base_pay, bonus in motihari_zones:
            ServiceableZone.objects.get_or_create(
                pincode=pin,
                defaults={
                    "block_name": blk, "is_town": is_town, "sla_days": 2,
                    "customer_delivery_fee": cust_fee, "free_delivery_min_order": free_min,
                    "delivery_boy_base_payout": base_pay, "delivery_boy_extra_bonus": bonus,
                },
            )

        cats = [
            ("Mobiles", "mobiles", "phone-portrait-outline", Decimal("5.00"), False, False, 1),
            ("Women", "women", "woman-outline", Decimal("10.00"), True, False, 2),
            ("Men", "men", "shirt-outline", Decimal("10.00"), True, False, 3),
            ("Shoes", "shoes", "footsteps-outline", Decimal("10.00"), False, True, 4),
            ("Electronics", "electronics", "headset-outline", Decimal("8.00"), False, False, 5),
            ("Home", "home", "home-outline", Decimal("9.00"), False, False, 6),
            ("Food (1 Hr)", "food", "fast-food-outline", Decimal("5.00"), False, False, 0),
            ("Beauty", "beauty", "sparkles-outline", Decimal("12.00"), False, False, 7),
        ]
        cat_map = {}
        for name, slug, icon, comm, is_f, is_fw, order in cats:
            c, _ = Category.objects.get_or_create(
                slug=slug,
                defaults={"name": name, "icon_name": icon, "commission_percent": comm, "is_fashion": is_f, "is_footwear": is_fw, "sort_order": order},
            )
            cat_map[slug] = c

        HomeBanner.objects.get_or_create(
            title="Mega Sale",
            defaults={
                "discount_text": "UP TO 70% OFF",
                "subtitle": "55+ Top Branded Products · Motihari 2-Day Express",
                "bg_color_start": "#1565FF", "bg_color_end": "#2563EB",
                "button_text": "Shop Now", "target_type": "CATEGORY", "target_value": "women",
            },
        )

        for item in CATALOG_DATA:
            data = dict(item)
            slug = data.pop("cat")
            Product.objects.get_or_create(
                title=data["title"],
                defaults={
                    **data,
                    "category": cat_map[slug],
                    "seller": users["SELLER"],
                    "stock": 30,
                    "rating": Decimal("4.5"),
                    "review_count": 240,
                    "is_approved": True,
                },
            )

        saheb_food_seller = users["sahebkumarsahni0@gmail.com"]
        for item in FOOD_CATALOG_DATA:
            data = dict(item)
            slug = data.pop("cat")
            data.pop("is_saheb_food", None)
            Product.objects.get_or_create(
                title=data["title"],
                defaults={
                    **data,
                    "category": cat_map[slug],
                    "seller": saheb_food_seller,
                    "stock": 50,
                    "rating": Decimal("4.8"),
                    "review_count": 180,
                    "is_approved": True,
                },
            )

        Coupon.objects.get_or_create(code="SHOPX10", defaults={"discount_percent": 10, "max_discount": 500, "min_order_amount": 499})
        PlatformSetting.get_solo()
        self.stdout.write(self.style.SUCCESS(f"ShopX v2 seeded {len(CATALOG_DATA)} professional products across 7 categories!"))
