using ChemistryCafeAPI.Models;
using ChemistryCafeAPI.Services;
using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace ChemistryCafeAPI.Tests
{
    /// <summary>
    /// Gives the role of a new user from the DEFAULT_USER_ROLE setting.
    /// </summary>
    [TestClass]
    public class NewUserRoleTests
    {
        [TestMethod]
        [DataRow("Admin", Role.Admin)]
        [DataRow("admin", Role.Admin)]
        [DataRow(" Verifier ", Role.Verifier)]
        [DataRow("None", Role.None)]
        public void NewUserRole_UsesTheSetting(string setting, Role expected)
        {
            Assert.AreEqual(expected, UserService.NewUserRole(setting));
        }

        [TestMethod]
        [DataRow(null)]
        [DataRow("")]
        [DataRow("Owner")]
        [DataRow("5")]
        public void NewUserRole_GivesNoneForAnEmptyOrUnknownSetting(string? setting)
        {
            Assert.AreEqual(Role.None, UserService.NewUserRole(setting));
        }
    }
}
