// Admin screens live in their own chunk: customers never download them.
export { AdminHome, AdminStats } from './Dashboard';
export { AdminOrders, AdminOrder, CancelSheet } from './Orders';
export { AdminMenu, DishEditor, CategorySheet } from './Menu';
export { AdminPromos, PromoEditor, BannerEditor } from './Promos';
export { AdminReviews, AdminCustomers, CustomerSheet, AdminAdmins, AdminBroadcast } from './People';
export { AdminSettings } from './Settings';
