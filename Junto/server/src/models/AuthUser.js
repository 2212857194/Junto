import AuthUsersRepository from "../../infra/drizzle/repositories/AuthUsersRepository.js";

const AuthUser = {
  async findById(userId) {
    return await AuthUsersRepository.findById(userId);
  },

  async findByEmail(email) {
    return await AuthUsersRepository.findByEmail(email);
  },

  async create(userData) {
    return await AuthUsersRepository.create(userData);
  },

  async update(userId, updateData) {
    return await AuthUsersRepository.update(userId, updateData);
  },

  async delete(userId) {
    return await AuthUsersRepository.delete(userId);
  },

  async findMany(options) {
    return await AuthUsersRepository.findMany(options);
  },

  async findActiveUsers(options) {
    return await AuthUsersRepository.findActiveUsers(options);
  },

  async findByConfirmationToken(token) {
    return await AuthUsersRepository.findByConfirmationToken(token);
  },

  async findByRecoveryToken(token) {
    return await AuthUsersRepository.findByRecoveryToken(token);
  },

  async confirmEmail(userId) {
    return await AuthUsersRepository.confirmEmail(userId);
  },

  async updateLastSignIn(userId) {
    return await AuthUsersRepository.updateLastSignIn(userId);
  },

  async searchUsers(searchTerm, options) {
    return await AuthUsersRepository.searchUsers(searchTerm, options);
  },

  async getStats() {
    return await AuthUsersRepository.getStats();
  },

  async isEmailAvailable(email) {
    const existingUser = await AuthUsersRepository.findByEmail(email);
    return !existingUser;
  },

  async banUser(userId, untilDate) {
    return await AuthUsersRepository.update(userId, {
      banned_until: untilDate,
    });
  },

  async unbanUser(userId) {
    return await AuthUsersRepository.update(userId, {
      banned_until: null,
    });
  },

  async softDelete(userId) {
    return await AuthUsersRepository.update(userId, {
      deleted_at: new Date(),
    });
  },

  async restoreUser(userId) {
    return await AuthUsersRepository.update(userId, {
      deleted_at: null,
    });
  },

  async updateEmail(userId, newEmail) {
    return await AuthUsersRepository.update(userId, {
      email: newEmail,
      email_confirmed_at: null,
    });
  },

  async setSuperAdmin(userId, isSuperAdmin) {
    return await AuthUsersRepository.update(userId, {
      is_super_admin: isSuperAdmin,
    });
  },
};

export default AuthUser;
